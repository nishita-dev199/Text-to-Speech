export const APP_NAME = 'Speak the TEXT'
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api'
export const WS_BASE_URL = (import.meta.env.VITE_WS_BASE_URL ?? '').replace(/\/$/, '')

export const SOURCE_LANGUAGES = [
  { id: 'auto', label: 'Auto-detect (85+ languages)', short: 'AUTO', locale: 'auto' },
  { id: 'en', label: 'English', short: 'EN', locale: 'en-US' },
  { id: 'hi', label: 'हिन्दी (Hindi)', short: 'HI', locale: 'hi-IN' },
  { id: 'es', label: 'Español (Spanish)', short: 'ES', locale: 'es-ES' },
  { id: 'fr', label: 'Français (French)', short: 'FR', locale: 'fr-FR' },
  { id: 'de', label: 'Deutsch (German)', short: 'DE', locale: 'de-DE' },
  { id: 'ja', label: '日本語 (Japanese)', short: 'JA', locale: 'ja-JP' },
  { id: 'zh', label: '中文 (Chinese)', short: 'ZH', locale: 'cmn-CN' },
  { id: 'ar', label: 'العربية (Arabic)', short: 'AR', locale: 'ar-SA' },
  { id: 'pt', label: 'Português (Portuguese)', short: 'PT', locale: 'pt-BR' },
  { id: 'ko', label: '한국어 (Korean)', short: 'KO', locale: 'ko-KR' },
  { id: 'ru', label: 'Русский (Russian)', short: 'RU', locale: 'ru-RU' },
  { id: 'it', label: 'Italiano (Italian)', short: 'IT', locale: 'it-IT' },
  { id: 'bn', label: 'বাংলা (Bengali)', short: 'BN', locale: 'bn-IN' },
  { id: 'ta', label: 'தமிழ் (Tamil)', short: 'TA', locale: 'ta-IN' },
  { id: 'te', label: 'తెలుగు (Telugu)', short: 'TE', locale: 'te-IN' },
  { id: 'mr', label: 'मराठी (Marathi)', short: 'MR', locale: 'mr-IN' },
]

export const TARGET_LANGUAGES = [
  { id: 'none', label: 'No translation (Transcript only)', short: 'OFF' },
  ...SOURCE_LANGUAGES.filter((lang) => lang.id !== 'auto'),
]

export function normalizeLanguageId(code) {
  if (!code || String(code).toLowerCase() === 'auto') return 'auto'
  const raw = String(code).trim().toLowerCase()
  const match = SOURCE_LANGUAGES.find(
    (lang) => lang.id.toLowerCase() === raw || lang.locale.toLowerCase() === raw,
  )
  if (match) return match.id
  const base = raw.split('-')[0]
  const baseMatch = SOURCE_LANGUAGES.find((lang) => lang.id.toLowerCase() === base)
  return baseMatch ? baseMatch.id : String(code).trim()
}

export function getLanguageLabel(id) {
  if (!id || id === 'auto') return 'Auto-detect'
  const match = SOURCE_LANGUAGES.find(
    (lang) => lang.id.toLowerCase() === id.toLowerCase() || lang.locale.toLowerCase() === id.toLowerCase(),
  )
  return match ? match.label : id
}

export const HISTORY_KEY = 'speak-the-text-history'
export const HISTORY_LIMIT = 50
