import { useCallback, useEffect, useRef, useState } from 'react'
import { recordingsService } from '../services/recordings.js'
import { HISTORY_KEY, HISTORY_LIMIT } from '../utils/constants.js'

function readCache() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function writeCache(items) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, HISTORY_LIMIT)))
  } catch {}
}

function normalizeItem(record) {
  return {
    id: record.id,
    title: record.title || 'Recording',
    language: record.language || 'auto',
    targetLanguage: record.target_language ?? record.targetLanguage ?? null,
    provider: record.provider || null,
    source: record.transcript_text ?? record.source ?? '',
    translated: record.translated_text ?? record.translated ?? '',
    segments: Array.isArray(record.segments) ? record.segments : [],
    hasAudio: Boolean(record.has_audio ?? record.hasAudio ?? record.storage_path),
    durationSeconds: record.duration_seconds ?? record.durationSeconds ?? 0,
    createdAt: (() => {
      const value = record.created_at ?? record.createdAt
      if (value instanceof Date) return value.toISOString()
      return value ?? new Date().toISOString()
    })(),
  }
}

export function useHistory(enabled = true) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [realtimeStatus, setRealtimeStatus] = useState('off')
  const awaitTxIdRef = useRef(null)

  const registerAwaitTxId = useCallback((fn) => {
    awaitTxIdRef.current = typeof fn === 'function' ? fn : null
  }, [])

  const syncFromRealtime = useCallback((rows) => {
    if (!Array.isArray(rows)) return
    const normalized = rows.slice(0, HISTORY_LIMIT).map(normalizeItem)
    setItems(normalized)
    writeCache(normalized)
    setLoading(false)
  }, [])

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const response = await recordingsService.list(HISTORY_LIMIT)
      const normalized = (response?.data ?? []).map(normalizeItem)
      setItems(normalized)
      writeCache(normalized)
    } catch {
      setItems(readCache())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (enabled) refresh()
    else setLoading(false)
  }, [enabled, refresh])

  const addRecord = useCallback((record) => {
    const item = normalizeItem(record)
    setItems((prev) => {
      const next = [item, ...prev.filter((existing) => existing.id !== item.id)].slice(0, HISTORY_LIMIT)
      writeCache(next)
      return next
    })
    return item
  }, [])

  const saveSession = useCallback(
    async ({
      title,
      language = 'auto',
      targetLanguage = 'none',
      source = '',
      translated = '',
      durationSeconds = 0,
      audioBlob = null,
      mimeType = 'audio/webm',
      mode = 'VERBATIM',
    }) => {
      if (!source?.trim() && !audioBlob) return null

      let payload
      if (audioBlob) {
        const formData = new FormData()
        const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : 'webm'
        formData.append('audio', audioBlob, `recording-${Date.now()}.${ext}`)
        formData.append('title', title || `Session ${new Date().toLocaleTimeString()}`)
        formData.append('language', language)
        formData.append('targetLanguage', targetLanguage)
        formData.append('durationSeconds', String(durationSeconds || 0))
        formData.append('mode', mode)
        if (source?.trim()) formData.append('transcriptText', source.trim())
        if (translated?.trim()) formData.append('translatedText', translated.trim())
        payload = formData
      } else {
        payload = {
          title: title || `Session ${new Date().toLocaleTimeString()}`,
          language,
          targetLanguage,
          durationSeconds,
          transcriptText: source.trim(),
          translatedText: translated?.trim() || '',
        }
      }

      try {
        const response = await recordingsService.create(payload)
        const item = addRecord(response.data)
        if (response?.data?.txid && awaitTxIdRef.current) {
          awaitTxIdRef.current(response.data.txid, 10_000).catch(() => {})
        }
        return item
      } catch (error) {
        if (source?.trim()) {
          return addRecord({
            id: crypto.randomUUID(),
            title: title || 'Local session',
            language,
            targetLanguage,
            source: source.trim(),
            translated: translated?.trim() || '',
            durationSeconds,
            hasAudio: false,
            createdAt: new Date().toISOString(),
          })
        }
        throw error
      }
    },
    [addRecord],
  )

  const loadRecord = useCallback(async (id) => {
    try {
      const response = await recordingsService.getById(id)
      return normalizeItem(response.data)
    } catch {
      return null
    }
  }, [])

  const remove = useCallback(async (id) => {
    try {
      const response = await recordingsService.remove(id)
      if (response?.data?.txid && awaitTxIdRef.current) {
        awaitTxIdRef.current(response.data.txid, 10_000).catch(() => {})
      }
    } catch {}
    setItems((prev) => {
      const next = prev.filter((item) => item.id !== id)
      writeCache(next)
      return next
    })
  }, [])

  const clearAll = useCallback(async () => {
    await Promise.allSettled(items.map((item) => recordingsService.remove(item.id)))
    setItems([])
    writeCache([])
  }, [items])

  return {
    items,
    loading,
    realtimeStatus,
    setRealtimeStatus,
    syncFromRealtime,
    registerAwaitTxId,
    addRecord,
    saveSession,
    loadRecord,
    remove,
    clearAll,
  }
}
