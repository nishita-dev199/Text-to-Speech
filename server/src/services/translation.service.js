import { Type } from '@google/genai'
import env from '../config/env.js'
import { getLanguageName } from '../config/languages.js'
import ApiError from '../utils/ApiError.js'
import logger from '../utils/logger.js'
import { getGeminiClient } from './geminiClient.js'

export async function translateText({
  text,
  sourceLanguage = 'auto',
  targetLanguage = 'en',
}) {
  const trimmed = String(text ?? '').trim()
  if (!trimmed) {
    return {
      translatedText: '',
      detectedSourceLanguage: sourceLanguage,
    }
  }

  if (!targetLanguage || targetLanguage === 'none') {
    return {
      translatedText: '',
      detectedSourceLanguage: sourceLanguage,
    }
  }

  if (
    sourceLanguage &&
    sourceLanguage !== 'auto' &&
    sourceLanguage.split('-')[0].toLowerCase() === String(targetLanguage).split('-')[0].toLowerCase()
  ) {
    return {
      translatedText: trimmed,
      detectedSourceLanguage: sourceLanguage,
    }
  }

  const ai = getGeminiClient()
  const model = env.gemini.translateModel
  const sourceLabel = sourceLanguage === 'auto' ? 'auto-detected spoken language(s)' : getLanguageName(sourceLanguage)
  const targetLabel = getLanguageName(targetLanguage)

  try {
    const response = await ai.models.generateContent({
      model,
      contents: trimmed,
      config: {
        temperature: 0.1,
        systemInstruction:
          `You are a precise multilingual translator. Translate the user text from ${sourceLabel} into ${targetLabel} (${targetLanguage}). ` +
          'Preserve meaning, tone, punctuation, and formatting. If the input contains mixed languages (code-switching), translate all parts naturally into the target language. ' +
          'Do not explain or add commentary.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translatedText: {
              type: Type.STRING,
              description: 'The complete translated text in the target language.',
            },
            detectedSourceLanguage: {
              type: Type.STRING,
              description: 'BCP-47 or short ISO language code detected in the input text.',
            },
          },
          required: ['translatedText'],
        },
      },
    })

    const rawText = (response?.text ?? '').trim()
    let parsed = null
    try {
      parsed = JSON.parse(rawText)
    } catch {
      parsed = { translatedText: rawText, detectedSourceLanguage: sourceLanguage }
    }

    return {
      translatedText: String(parsed?.translatedText ?? '').trim(),
      detectedSourceLanguage: parsed?.detectedSourceLanguage || sourceLanguage,
    }
  } catch (error) {
    if (error instanceof ApiError) throw error
    logger.error('Gemini translation error:', error?.message ?? error)
    throw new ApiError(502, 'Translation service failed.')
  }
}

