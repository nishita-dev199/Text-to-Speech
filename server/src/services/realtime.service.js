import { createRealtime, rawSql } from '@neon/realtime/server'
import env from '../config/env.js'

const RECORDINGS_LIVE_SQL = `
SELECT r.id,
       r.title,
       r.status::text AS status,
       COALESCE(t.language, 'auto') AS language,
       t.target_language,
       COALESCE(t.text, '') AS transcript_text,
       t.translated_text,
       COALESCE(t.status::text, 'draft') AS transcript_status,
       (r.storage_path IS NOT NULL) AS has_audio,
       r.duration_seconds,
       r.created_at,
       r.updated_at
  FROM recordings r
  LEFT JOIN transcripts t ON t.recording_id = r.id
 ORDER BY r.created_at DESC
 LIMIT $1
`.trim()

let cachedServer = null

export function isRealtimeConfigured() {
  return Boolean(env.neon.realtimeSecret && env.db.name)
}

export function isDirectRealtimeConfigured() {
  return Boolean(isRealtimeConfigured() && env.neon.realtimeUrl)
}

export function getRealtimeServer() {
  if (!isRealtimeConfigured()) return null
  if (!cachedServer) {
    cachedServer = createRealtime({
      secret: env.neon.realtimeSecret,
      db: env.db.name,
      debugMode: env.nodeEnv === 'development',
    })
  }
  return cachedServer
}

export function recordingsLiveQuery(limit = 50) {
  const safeLimit = Number.isInteger(limit) && limit > 0 && limit <= 100 ? limit : 50
  return rawSql(RECORDINGS_LIVE_SQL, [safeLimit])
}

export async function sealRecordingsLiveQuery(limit = 50) {
  const realtime = getRealtimeServer()
  if (!realtime) {
    throw new Error('Neon Realtime is not configured.')
  }
  return realtime.seal({ query: recordingsLiveQuery(limit) })
}

export function createDirectRealtimeClient(options = {}) {
  if (!isDirectRealtimeConfigured()) {
    throw new Error('Neon Realtime URL and secret are required for direct subscriptions.')
  }
  return createRealtime({
    url: env.neon.realtimeUrl,
    secret: env.neon.realtimeSecret,
    db: env.db.name,
    debugMode: env.nodeEnv === 'development',
    ...options,
  })
}

