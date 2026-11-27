import { GoogleGenAI } from '@google/genai'
import env from '../config/env.js'
import ApiError from '../utils/ApiError.js'

let cachedKey = ''
const cachedClients = new Map()

export function isGeminiConfigured() {
  return Boolean(env.gemini.apiKey && env.gemini.apiKey.trim())
}

export function getGeminiClient({ apiVersion } = {}) {
  const apiKey = env.gemini.apiKey?.trim()
  if (!apiKey) {
    throw new ApiError(503, 'Speech service is not configured on the server.')
  }

  if (cachedKey !== apiKey) {
    cachedClients.clear()
    cachedKey = apiKey
  }

  const cacheKey = apiVersion || 'default'
  if (!cachedClients.has(cacheKey)) {
    const options = apiVersion ? { apiKey, httpOptions: { apiVersion } } : { apiKey }
    cachedClients.set(cacheKey, new GoogleGenAI(options))
  }

  return cachedClients.get(cacheKey)
}
