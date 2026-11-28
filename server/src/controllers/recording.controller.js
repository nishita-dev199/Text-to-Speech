import { createReadStream } from 'node:fs'
import { stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import env from '../config/env.js'
import * as recordings from '../models/recording.model.js'
import { isRealtimeConfigured, sealRecordingsLiveQuery, transcribe, translateText } from '../services/index.js'
import ApiError from '../utils/ApiError.js'
import asyncHandler from '../utils/asyncHandler.js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function assertUuid(id) {
  if (!UUID_RE.test(String(id ?? ''))) {
    throw new ApiError(400, 'Invalid recording ID format.')
  }
}

function resolveStoredFilePath(storagePath) {
  if (!storagePath) return null
  return path.join(env.uploadDir, path.basename(storagePath))
}

async function safeUnlink(filePath) {
  if (!filePath) return
  try {
    await unlink(filePath)
  } catch {
    // Missing or already-removed upload files do not block recording cleanup.
  }
}

export const listRecordings = asyncHandler(async (req, res) => {
  const limitParam = Number(req.query.limit)
  const limit = Number.isInteger(limitParam) && limitParam > 0 && limitParam <= 100 ? limitParam : 50
  const recordingList = await recordings.findAll(limit)
  res.json({ success: true, data: recordingList })
})

export const getRecordingsLiveQuery = asyncHandler(async (req, res) => {
  if (!isRealtimeConfigured()) {
    throw new ApiError(503, 'Realtime sync is not configured.')
  }
  const limitParam = Number(req.body?.limit ?? req.query?.limit)
  const limit = Number.isInteger(limitParam) && limitParam > 0 && limitParam <= 100 ? limitParam : 50
  const sealedQuery = await sealRecordingsLiveQuery(limit)
  res.json({ success: true, data: sealedQuery })
})

export const getRecording = asyncHandler(async (req, res) => {
  assertUuid(req.params.id)
  const recording = await recordings.findById(req.params.id)
  if (!recording) throw new ApiError(404, 'Recording not found')
  res.json({ success: true, data: recording })
})

export const getRecordingAudio = asyncHandler(async (req, res) => {
  assertUuid(req.params.id)
  const record = await recordings.findAudioMetaById(req.params.id)
  if (!record) throw new ApiError(404, 'Recording not found')

  const filePath = resolveStoredFilePath(record.storage_path)
  if (!filePath) throw new ApiError(404, 'No audio file is stored for this recording')

  try {
    await stat(filePath)
  } catch {
    throw new ApiError(404, 'Audio file not found on disk')
  }

  res.setHeader('Content-Type', record.mime_type || 'audio/webm')
  res.setHeader('Accept-Ranges', 'bytes')
  createReadStream(filePath).pipe(res)
})

export const createRecording = asyncHandler(async (req, res) => {
  const uploadedFile = req.file
  const body = req.body ?? {}
  const language = String(body.language || 'auto').trim() || 'auto'
  const targetLanguage = body.targetLanguage ? String(body.targetLanguage).trim() : null
  const mode = String(body.mode || 'VERBATIM').toUpperCase() === 'SMART' ? 'SMART' : 'VERBATIM'
  const diarization = body.diarization === true || body.diarization === 'true'
  const durationSeconds = Number(body.durationSeconds ?? 0) || 0
  const providedTranscript = typeof body.transcriptText === 'string' ? body.transcriptText.trim() : ''
  const providedTranslation = typeof body.translatedText === 'string' ? body.translatedText.trim() : ''

  if (!uploadedFile && !providedTranscript) {
    throw new ApiError(400, 'Provide an audio file ("audio") or a non-empty "transcriptText".')
  }

  let customVocabulary = []
  if (typeof body.customVocabulary === 'string' && body.customVocabulary.trim()) {
    customVocabulary = body.customVocabulary
      .split(',')
      .map((term) => term.trim())
      .filter(Boolean)
  } else if (Array.isArray(body.customVocabulary)) {
    customVocabulary = body.customVocabulary.map((term) => String(term).trim()).filter(Boolean)
  }

  try {
    let transcriptResult
    if (uploadedFile && !providedTranscript) {
      transcriptResult = await transcribe({
        filePath: uploadedFile.path,
        mimeType: uploadedFile.mimetype || 'audio/webm',
        language,
        mode,
        diarization,
        customVocabulary,
      })
    } else {
      transcriptResult = {
        text: providedTranscript,
        language,
        provider: body.provider || (uploadedFile ? env.gemini.liveTranscribeModel : 'manual'),
        confidenceScore: null,
        segments: [],
      }
    }

    let translatedText = providedTranslation || null
    if (!translatedText && targetLanguage && targetLanguage !== 'none' && transcriptResult.text) {
      const translation = await translateText({
        text: transcriptResult.text,
        sourceLanguage: transcriptResult.language || language,
        targetLanguage,
      })
      translatedText = translation.translatedText || null
    }

    const title =
      String(body.title || '').trim() ||
      uploadedFile?.originalname ||
      `Recording ${new Date().toLocaleString()}`

    const saved = await recordings.createWithTranscript({
      title,
      originalFilename: uploadedFile?.originalname ?? null,
      mimeType: uploadedFile?.mimetype ?? null,
      durationSeconds,
      storagePath: uploadedFile ? path.basename(uploadedFile.path) : null,
      status: 'completed',
      transcript: {
        ...transcriptResult,
        targetLanguage: targetLanguage && targetLanguage !== 'none' ? targetLanguage : null,
        translatedText,
        status: 'completed',
      },
    })

    res.status(201).json({ success: true, data: saved })
  } catch (error) {
    if (uploadedFile?.path) {
      await safeUnlink(uploadedFile.path)
    }
    throw error
  }
})

export const deleteRecording = asyncHandler(async (req, res) => {
  assertUuid(req.params.id)
  const deleted = await recordings.remove(req.params.id)
  if (!deleted) throw new ApiError(404, 'Recording not found')

  const filePath = resolveStoredFilePath(deleted.storage_path)
  if (filePath) await safeUnlink(filePath)

  res.json({
    success: true,
    data: {
      id: deleted.id,
      ...(deleted.txid ? { txid: deleted.txid } : {}),
    },
  })
})
