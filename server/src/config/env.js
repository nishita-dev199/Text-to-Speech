import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const repoRoot = path.resolve(serverDir, '..')


dotenv.config({ path: path.join(serverDir, '.env') })
dotenv.config({ path: path.join(repoRoot, '.env') })

const toNumber = (value, fallback) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const toBoolean = (value, fallback) => {
  if (value === undefined || value === '') return fallback
  return !['false', '0', 'no', 'off'].includes(String(value).toLowerCase())
}

const uploadDirEnv = process.env.UPLOAD_DIR ?? 'uploads'
const resolvedUploadDir = path.isAbsolute(uploadDirEnv)
  ? uploadDirEnv
  : path.resolve(serverDir, uploadDirEnv)

const dataDirEnv = process.env.DATA_DIR ?? 'data'
const resolvedDataDir = path.isAbsolute(dataDirEnv)
  ? dataDirEnv
  : path.resolve(serverDir, dataDirEnv)

const corsOriginRaw = process.env.CORS_ORIGIN ?? 'http://localhost:5173'
const corsOrigins = corsOriginRaw
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean)

const ephemeralSessionSecret = randomBytes(32).toString('hex')

export const env = {
  serverDir,
  repoRoot,
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: toNumber(process.env.PORT, 3000),
  corsOrigin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
  auth: {
    accessKey: process.env.APP_ACCESS_KEY ?? '',
    sessionSecret: process.env.SESSION_SECRET || ephemeralSessionSecret,
  },
  rateLimit: {
    windowMs: toNumber(process.env.RATE_LIMIT_WINDOW_MS, 60_000),
    maxRequests: toNumber(process.env.RATE_LIMIT_MAX, 120),
    aiMaxRequests: toNumber(process.env.AI_RATE_LIMIT_MAX, 30),
  },
  databaseUrl: process.env.DATABASE_URL ?? null,
  databaseUrlUnpooled: process.env.DATABASE_URL_UNPOOLED ?? null,
  dbSsl: toBoolean(process.env.DB_SSL, false),
  db: {
    host: process.env.DB_HOST ?? 'localhost',
    port: toNumber(process.env.DB_PORT, 5432),
    name: (() => {
      const url = process.env.DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED
      if (url) {
        try {
          const parsed = new URL(url).pathname.replace(/^\/+/, '')
          if (parsed) return parsed
        } catch {}
      }
      return process.env.DB_NAME ?? 'speech_to_text'
    })(),
    user: process.env.DB_USER ?? 'stt_user',
    password: process.env.DB_PASSWORD ?? 'stt_password',
  },
  neon: {
    branch: process.env.NEON_BRANCH ?? null,
    branchId: process.env.NEON_BRANCH_ID ?? null,
    realtimeUrl: process.env.NEON_REALTIME_URL ?? null,
    realtimeSecret: process.env.NEON_REALTIME_SECRET ?? null,
  },
  localStoreFallback: toBoolean(process.env.LOCAL_STORE_FALLBACK, true),
  dataDir: resolvedDataDir,
  uploadDir: resolvedUploadDir,
  maxUploadBytes: toNumber(process.env.MAX_UPLOAD_MB, 25) * 1024 * 1024,
  gemini: {
    apiKey: process.env.GEMINI_API_KEY ?? process.env.STT_API_KEY ?? '',
    transcribeModel: process.env.GEMINI_TRANSCRIBE_MODEL ?? 'gemini-3.5-transcribe',
    liveTranscribeModel: process.env.GEMINI_LIVE_TRANSCRIBE_MODEL ?? 'gemini-3.5-transcribe-live',
    translateModel: process.env.GEMINI_TRANSLATE_MODEL ?? 'gemini-3.5-flash-lite',
  },
}

export default env
