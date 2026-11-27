export const SUPPORTED_LANGUAGES = [
  { id: 'auto', label: 'Auto-detect (Multilingual)', short: 'AUTO', bcp47: '' },
  { id: 'en', label: 'English', short: 'EN', bcp47: 'en-US' },
  { id: 'hi', label: 'हिन्दी (Hindi)', short: 'HI', bcp47: 'hi-IN' },
  { id: 'es', label: 'Español (Spanish)', short: 'ES', bcp47: 'es-ES' },
  { id: 'fr', label: 'Français (French)', short: 'FR', bcp47: 'fr-FR' },
  { id: 'de', label: 'Deutsch (German)', short: 'DE', bcp47: 'de-DE' },
  { id: 'ja', label: '日本語 (Japanese)', short: 'JA', bcp47: 'ja-JP' },
  { id: 'zh', label: '中文 (Chinese)', short: 'ZH', bcp47: 'cmn-CN' },
  { id: 'ar', label: 'العربية (Arabic)', short: 'AR', bcp47: 'ar-SA' },
  { id: 'pt', label: 'Português (Portuguese)', short: 'PT', bcp47: 'pt-BR' },
  { id: 'ko', label: '한국어 (Korean)', short: 'KO', bcp47: 'ko-KR' },
  { id: 'ru', label: 'Русский (Russian)', short: 'RU', bcp47: 'ru-RU' },
  { id: 'it', label: 'Italiano (Italian)', short: 'IT', bcp47: 'it-IT' },
  { id: 'bn', label: 'বাংলা (Bengali)', short: 'BN', bcp47: 'bn-IN' },
  { id: 'ta', label: 'தமிழ் (Tamil)', short: 'TA', bcp47: 'ta-IN' },
  { id: 'te', label: 'తెలుగు (Telugu)', short: 'TE', bcp47: 'te-IN' },
  { id: 'mr', label: 'मराठी (Marathi)', short: 'MR', bcp47: 'mr-IN' },
]

export function resolveBcp47(language = 'auto') {
  const normalized = String(language || 'auto').trim()
  if (!normalized || normalized.toLowerCase() === 'auto') return null
  const found = SUPPORTED_LANGUAGES.find(
    (entry) => entry.id.toLowerCase() === normalized.toLowerCase() || entry.bcp47.toLowerCase() === normalized.toLowerCase(),
  )
  if (found) return found.bcp47 || null
  return normalized
}

export function getLanguageName(code) {
  if (!code || code === 'auto') return 'Auto-detected language'
  const found = SUPPORTED_LANGUAGES.find(
    (entry) => entry.id.toLowerCase() === code.toLowerCase() || entry.bcp47.toLowerCase() === code.toLowerCase(),
  )
  return found ? found.label : code
}

