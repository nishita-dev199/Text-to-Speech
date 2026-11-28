import { isConnectionError, pool, query } from '../config/database.js'
import env from '../config/env.js'
import logger from '../utils/logger.js'
import * as localStore from './localStore.js'

let warnedFallback = false

async function withFallback(pgAction, fallbackAction) {
  try {
    return await pgAction()
  } catch (error) {
    if (env.localStoreFallback && isConnectionError(error)) {
      if (!warnedFallback) {
        warnedFallback = true
        logger.warn('PostgreSQL unavailable — using local JSON store fallback at server/data/recordings.json')
      }
      return fallbackAction()
    }
    throw error
  }
}

export async function findAll(limit = 50) {
  return withFallback(
    async () => {
      const { rows } = await query(
        `SELECT r.id,
                r.title,
                r.status,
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
          LIMIT $1`,
        [limit],
      )
      return rows
    },
    () => localStore.findAll(limit),
  )
}

export async function findById(id) {
  return withFallback(
    async () => {
      const { rows } = await query(
        `SELECT r.id,
                r.title,
                r.status,
                r.duration_seconds,
                r.created_at,
                r.updated_at,
                (r.storage_path IS NOT NULL) AS has_audio,
                t.id AS transcript_id,
                COALESCE(t.language, 'auto') AS language,
                t.target_language,
                COALESCE(t.text, '') AS transcript_text,
                t.translated_text,
                t.confidence_score,
                COALESCE(t.status::text, 'draft') AS transcript_status
           FROM recordings r
           LEFT JOIN transcripts t ON t.recording_id = r.id
          WHERE r.id = $1`,
        [id],
      )
      const record = rows[0] ?? null
      if (!record) return null

      if (record.transcript_id) {
        const segResult = await query(
          `SELECT id, transcript_id, start_ms, end_ms, text, confidence, speaker, position
             FROM transcript_segments
            WHERE transcript_id = $1
            ORDER BY position ASC`,
          [record.transcript_id],
        )
        record.segments = segResult.rows
      } else {
        record.segments = []
      }

      return record
    },
    () => localStore.findById(id),
  )
}

export async function findAudioMetaById(id) {
  return withFallback(
    async () => {
      const { rows } = await query(
        `SELECT id, storage_path, mime_type
           FROM recordings
          WHERE id = $1`,
        [id],
      )
      return rows[0] ?? null
    },
    () => localStore.findAudioMetaById(id),
  )
}

export async function createWithTranscript({
  title,
  originalFilename = null,
  mimeType = null,
  durationSeconds = 0,
  storagePath = null,
  status = 'completed',
  transcript = {},
}) {
  return withFallback(
    async () => {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')

        const recResult = await client.query(
          `INSERT INTO recordings (title, original_filename, mime_type, duration_seconds, storage_path, status)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id, title, status, duration_seconds, storage_path, created_at, updated_at`,
          [title, originalFilename, mimeType, Math.max(0, Math.round(durationSeconds)), storagePath, status],
        )
        const recording = recResult.rows[0]

        const trResult = await client.query(
          `INSERT INTO transcripts (
             recording_id, language, target_language, provider, text, translated_text, confidence_score, status
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id, language, target_language, text, translated_text, confidence_score, status,
                     pg_current_xact_id()::text AS txid`,
          [
            recording.id,
            transcript.language ?? 'auto',
            transcript.targetLanguage ?? null,
            transcript.provider ?? null,
            transcript.text ?? '',
            transcript.translatedText ?? null,
            transcript.confidenceScore ?? null,
            transcript.status ?? 'completed',
          ],
        )
        const tr = trResult.rows[0]

        const segments = []
        for (const [index, seg] of (transcript.segments ?? []).entries()) {
          const startMs = Math.max(0, Math.round(seg.startMs ?? 0))
          const endMs = Math.max(startMs, Math.round(seg.endMs ?? startMs))
          const segResult = await client.query(
            `INSERT INTO transcript_segments (
               transcript_id, start_ms, end_ms, text, confidence, speaker, position
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id, transcript_id, start_ms, end_ms, text, confidence, speaker, position`,
            [tr.id, startMs, endMs, seg.text ?? '', seg.confidence ?? null, seg.speaker ?? null, seg.position ?? index],
          )
          segments.push(segResult.rows[0])
        }

        await client.query('COMMIT')
        return {
          id: recording.id,
          title: recording.title,
          status: recording.status,
          duration_seconds: recording.duration_seconds,
          created_at: recording.created_at,
          updated_at: recording.updated_at,
          has_audio: Boolean(recording.storage_path),
          transcript_id: tr.id,
          language: tr.language,
          target_language: tr.target_language,
          transcript_text: tr.text,
          translated_text: tr.translated_text,
          confidence_score: tr.confidence_score,
          transcript_status: tr.status,
          segments,
          txid: tr.txid,
        }
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },
    () =>
      localStore.createWithTranscript({
        title,
        originalFilename,
        mimeType,
        durationSeconds,
        storagePath,
        status,
        transcript,
      }),
  )
}

export async function remove(id) {
  return withFallback(
    async () => {
      const { rows } = await query(
        `DELETE FROM recordings
          WHERE id = $1
         RETURNING id, storage_path, pg_current_xact_id()::text AS txid`,
        [id],
      )
      return rows[0] ?? null
    },
    () => localStore.remove(id),
  )
}
