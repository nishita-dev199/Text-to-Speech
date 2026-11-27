import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import env from '../config/env.js'

const storePath = path.join(env.dataDir, 'recordings.json')
let writeQueue = Promise.resolve()

async function ensureStore() {
  await mkdir(env.dataDir, { recursive: true })
  try {
    const raw = await readFile(storePath, 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

function enqueueWrite(task) {
  const next = writeQueue.then(task, task)
  writeQueue = next.catch(() => {})
  return next
}

async function saveAll(records) {
  await mkdir(env.dataDir, { recursive: true })
  const tempPath = `${storePath}.tmp`
  await writeFile(tempPath, JSON.stringify(records, null, 2), 'utf8')
  await rename(tempPath, storePath)
}

function toPublicSummary(record) {
  return {
    id: record.id,
    title: record.title,
    status: record.status,
    language: record.language ?? 'auto',
    target_language: record.target_language ?? null,
    transcript_text: record.transcript_text ?? '',
    translated_text: record.translated_text ?? null,
    transcript_status: record.transcript_status ?? 'draft',
    has_audio: Boolean(record.storage_path),
    duration_seconds: record.duration_seconds ?? 0,
    created_at: record.created_at,
    updated_at: record.updated_at,
  }
}

function toPublicDetail(record) {
  return {
    ...toPublicSummary(record),
    transcript_id: record.transcript_id ?? null,
    confidence_score: record.confidence_score ?? null,
    segments: Array.isArray(record.segments) ? record.segments : [],
  }
}

export async function findAll(limit = 50) {
  const records = await ensureStore()
  return records
    .slice()
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, limit)
    .map(toPublicSummary)
}

export async function findById(id) {
  const records = await ensureStore()
  const found = records.find((item) => item.id === id)
  return found ? toPublicDetail(found) : null
}

export async function findAudioMetaById(id) {
  const records = await ensureStore()
  const found = records.find((item) => item.id === id)
  if (!found) return null
  return {
    id: found.id,
    storage_path: found.storage_path ?? null,
    mime_type: found.mime_type ?? null,
  }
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
  return enqueueWrite(async () => {
    const records = await ensureStore()
    const now = new Date().toISOString()
    const recordingId = randomUUID()
    const transcriptId = randomUUID()
    const segments = (transcript.segments ?? []).map((seg, index) => ({
      id: randomUUID(),
      transcript_id: transcriptId,
      start_ms: Math.max(0, Math.round(seg.startMs ?? 0)),
      end_ms: Math.max(Math.round(seg.startMs ?? 0), Math.round(seg.endMs ?? seg.startMs ?? 0)),
      text: seg.text ?? '',
      confidence: seg.confidence ?? null,
      speaker: seg.speaker ?? null,
      position: seg.position ?? index,
    }))

    const entry = {
      id: recordingId,
      user_id: null,
      title,
      original_filename: originalFilename,
      mime_type: mimeType,
      storage_path: storagePath,
      duration_seconds: Math.max(0, Math.round(durationSeconds)),
      status,
      has_audio: Boolean(storagePath),
      created_at: now,
      updated_at: now,
      transcript_id: transcriptId,
      language: transcript.language ?? 'auto',
      target_language: transcript.targetLanguage ?? null,
      provider: transcript.provider ?? null,
      transcript_text: transcript.text ?? '',
      translated_text: transcript.translatedText ?? null,
      confidence_score: transcript.confidenceScore ?? null,
      transcript_status: transcript.status ?? 'completed',
      segments,
    }

    records.unshift(entry)
    await saveAll(records)
    return toPublicDetail(entry)
  })
}

export async function remove(id) {
  return enqueueWrite(async () => {
    const records = await ensureStore()
    const index = records.findIndex((item) => item.id === id)
    if (index === -1) return null
    const [deleted] = records.splice(index, 1)
    await saveAll(records)
    return {
      id: deleted.id,
      storage_path: deleted.storage_path ?? null,
    }
  })
}
