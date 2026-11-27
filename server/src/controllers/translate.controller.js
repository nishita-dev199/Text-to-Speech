import { SUPPORTED_LANGUAGES } from '../config/languages.js'
import { translateText } from '../services/index.js'
import ApiError from '../utils/ApiError.js'
import asyncHandler from '../utils/asyncHandler.js'

export const getLanguages = asyncHandler(async (req, res) => {
  res.json({ success: true, data: SUPPORTED_LANGUAGES })
})

export const translate = asyncHandler(async (req, res) => {
  const { text, sourceLanguage = 'auto', targetLanguage } = req.body ?? {}

  if (typeof text !== 'string') {
    throw new ApiError(400, '"text" must be a string.')
  }
  if (!targetLanguage || typeof targetLanguage !== 'string') {
    throw new ApiError(400, '"targetLanguage" is required.')
  }

  const translation = await translateText({ text, sourceLanguage, targetLanguage })
  res.json({ success: true, data: translation })
})

