import { isGeminiConfigured } from '../services/index.js'
import asyncHandler from '../utils/asyncHandler.js'

export const getHealth = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      geminiConfigured: isGeminiConfigured(),
    },
  })
})
