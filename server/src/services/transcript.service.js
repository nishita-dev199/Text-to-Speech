import { readFile, stat } from 'node:fs/promises'
import { Type } from '@google/genai'
import env from '../config/env.js'
import { getLanguageName, resolveBcp47 } from '../config/languages.js'
import ApiError from '../utils/ApiError.js'
import logger from '../utils/logger.js'
import { getGeminiClient } from './geminiClient.js'

const INLINE_LIMIT_BYTES = 15 * 1024 * 1024

function normalizeAudioMimeType(mimeType = 'audio/webm') {
  const base = String(mimeType || 'audio/webm')
    .split(';')[0]
    .trim()
    .toLowerCase()
  if (base === 'video/webm') return 'audio/webm'
  if (base === 'application/ogg') return 'audio/ogg'
  if (base === 'audio/x-wav') return 'audio/wav'
  if (base === 'audio/x-m4a') return 'audio/mp4'
  return base || 'audio/webm'
}

function parseOffsetToMs(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.round(value))
  if (typeof value !== 'string') return 0
  const match = value.match(/^([\d.]+)\s*s?$/i)
  return match ? Math.max(0, Math.round(Number(match[1]) * 1000)) : 0
}

function buildSegmentsFromWords(words = []) {
  if (!Array.isArray(words) || words.length === 0) return []
  const segments = []
  let current = null

  for (const item of words) {
    const wordText = item.word ?? item.text ?? ''
    if (!wordText) continue
    const startMs = parseOffsetToMs(item.startOffset ?? item.start_offset ?? item.start_time ?? item.startTime)
    const endMs = Math.max(
      startMs,
      parseOffsetToMs(item.endOffset ?? item.end_offset ?? item.end_time ?? item.endTime),
    )
    const speaker =
      item.speakerLabel ?? item.speaker ?? (item.speaker_tag != null ? `Speaker ${item.speaker_tag}` : null)

    const shouldSplit =
      !current ||
      (speaker && current.speaker && speaker !== current.speaker) ||
      current.words.length >= 24 ||
      /[.!?।]$/.test(current.text)

    if (shouldSplit) {
      if (current) segments.push(current)
      current = {
        startMs,
        endMs,
        text: wordText,
        speaker,
        confidence: item.confidence ?? null,
        words: [wordText],
      }
    } else {
      current.endMs = Math.max(current.endMs, endMs)
      current.text = `${current.text} ${wordText}`.trim()
      current.words.push(wordText)
    }
  }

  if (current) segments.push(current)

  return segments.map((seg, position) => ({
    startMs: seg.startMs,
    endMs: seg.endMs,
    text: seg.text,
    speaker: seg.speaker,
    confidence: seg.confidence,
    position,
  }))
}

async function buildAudioPart({ ai, filePath, buffer, mimeType }) {
  if (buffer) {
    return {
      part: {
        inlineData: {
          mimeType,
          data: buffer.toString('base64'),
        },
      },
      uploadedFile: null,
    }
  }

  const fileStats = await stat(filePath)
  if (fileStats.size <= INLINE_LIMIT_BYTES) {
    const fileBytes = await readFile(filePath)
    return {
      part: {
        inlineData: {
          mimeType,
          data: fileBytes.toString('base64'),
        },
      },
      uploadedFile: null,
    }
  }

  const uploadedFile = await ai.files.upload({
    file: filePath,
    config: { mimeType },
  })

  return {
    part: {
      fileData: {
        fileUri: uploadedFile.uri,
        mimeType: uploadedFile.mimeType || mimeType,
      },
    },
    uploadedFile,
  }
}

export async function transcribe({
  filePath,
  buffer,
  mimeType = 'audio/webm',
  language = 'auto',
  mode = 'VERBATIM',
  diarization = false,
  customVocabulary = [],
}) {
  if (!filePath && !buffer) {
    throw new ApiError(400, 'An audio file or buffer is required for transcription.')
  }

  const model = env.gemini.transcribeModel
  const isDedicatedTranscribeModel = /transcribe/i.test(model)
  // Specialized gemini-3.5-transcribe and audioTranscriptionConfig require v1alpha.
  const ai = getGeminiClient(isDedicatedTranscribeModel ? { apiVersion: 'v1alpha' } : undefined)
  const bcp47 = resolveBcp47(language)
  const cleanMimeType = normalizeAudioMimeType(mimeType)
  const normalizedMode = String(mode || 'VERBATIM').toUpperCase() === 'SMART' ? 'SMART' : 'VERBATIM'
  const vocab = Array.isArray(customVocabulary) ? customVocabulary.filter(Boolean).slice(0, 1000) : []

  let uploadedFile = null
  try {
    const prepared = await buildAudioPart({ ai, filePath, buffer, mimeType: cleanMimeType })
    uploadedFile = prepared.uploadedFile

    if (isDedicatedTranscribeModel) {
      const audioTranscriptionConfig = {
        languageCodes: bcp47 ? [bcp47] : [],
        mode: normalizedMode,
      }

      if (vocab.length > 0) {
        audioTranscriptionConfig.customVocabulary = vocab
      } else if (normalizedMode === 'VERBATIM') {
        audioTranscriptionConfig.wordTimestamp = true
        if (diarization) audioTranscriptionConfig.diarization = true
      }

      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [prepared.part],
          },
        ],
        config: {
          audioTranscriptionConfig,
        },
      })

      const candidate = response?.candidates?.[0]
      const rawParts = candidate?.content?.parts ?? []
      const text = (response?.text || rawParts.map((part) => part.text ?? '').join('')).trim()

      const words = []
      let detectedLanguage = bcp47 || (language === 'auto' ? 'auto' : language)

      for (const part of rawParts) {
        if (part?.languageCode) detectedLanguage = part.languageCode
        if (Array.isArray(part?.words)) words.push(...part.words)
      }

      return {
        text,
        language: detectedLanguage || 'auto',
        provider: model,
        confidenceScore: null,
        segments: buildSegmentsFromWords(words),
      }
    }

    // Fallback for general multimodal Gemini models (e.g. gemini-3.5-flash) on v1beta,
    // which do not accept audioTranscriptionConfig in generation_config.
    const languageInstruction = bcp47
      ? `The expected language is ${getLanguageName(language)} (${bcp47}).`
      : 'Automatically detect the spoken language(s), including any code-switching.'
    const modeInstruction =
      normalizedMode === 'SMART'
        ? 'Clean up filler words and disfluencies, fix punctuation, and format cleanly.'
        : 'Transcribe verbatim word-for-word.'

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text:
                `Transcribe the speech in this audio accurately. ${languageInstruction} ${modeInstruction} ` +
                `${diarization ? 'Label distinct speakers if multiple speakers are present.' : ''} ` +
                'If the audio contains only silence or no intelligible speech, return an empty string for text.',
            },
            prepared.part,
          ],
        },
      ],
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING },
            detectedLanguage: { type: Type.STRING },
          },
          required: ['text', 'detectedLanguage'],
        },
      },
    })

    let parsed = {}
    try {
      parsed = JSON.parse((response?.text || '{}').trim())
    } catch {
      parsed = { text: (response?.text || '').trim(), detectedLanguage: bcp47 || language }
    }

    return {
      text: String(parsed?.text ?? '').trim(),
      language: parsed?.detectedLanguage || bcp47 || (language === 'auto' ? 'auto' : language),
      provider: model,
      confidenceScore: null,
      segments: [],
    }
  } catch (error) {
    if (error instanceof ApiError) throw error
    logger.error('Gemini transcription error:', error?.message ?? error)
    throw new ApiError(502, 'Speech transcription service failed.')
  } finally {
    if (uploadedFile?.name) {
      ai.files.delete({ name: uploadedFile.name }).catch(() => {})
    }
  }
}
