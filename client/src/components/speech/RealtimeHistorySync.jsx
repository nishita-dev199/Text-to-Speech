import { useCallback, useEffect, useState } from 'react'
import { useLiveQuery } from '@neon/realtime-react'
import { fetchSealedRecordings, realtimeClient } from '../../services/realtime.js'
import { HISTORY_LIMIT } from '../../utils/constants.js'

function RealtimeSubscriber({ sealedQuery, limit, onRows, onStatusChange, onRegisterAwaitTxId }) {
  const refreshQuery = useCallback(() => fetchSealedRecordings(limit), [limit])
  const { data, status, utils } = useLiveQuery(sealedQuery, { refreshQuery })

  useEffect(() => {
    onStatusChange?.(status)
  }, [status, onStatusChange])

  useEffect(() => {
    onRegisterAwaitTxId?.(utils.awaitTxId)
    return () => onRegisterAwaitTxId?.(null)
  }, [utils, onRegisterAwaitTxId])

  useEffect(() => {
    if (Array.isArray(data)) {
      onRows?.(data)
    }
  }, [data, onRows])

  return null
}

export default function RealtimeHistorySync({
  enabled,
  limit = HISTORY_LIMIT,
  onRows,
  onStatusChange,
  onRegisterAwaitTxId,
}) {
  const [sealed, setSealed] = useState(null)

  useEffect(() => {
    if (!enabled || !realtimeClient) {
      setSealed(null)
      onStatusChange?.('off')
      return
    }

    let cancelled = false
    onStatusChange?.('connecting')

    fetchSealedRecordings(limit)
      .then((sealedQuery) => {
        if (!cancelled) setSealed({ limit, sealedQuery })
      })
      .catch(() => {
        if (!cancelled) {
          setSealed(null)
          onStatusChange?.('off')
        }
      })

    return () => {
      cancelled = true
    }
  }, [enabled, limit, onStatusChange])

  if (!enabled || !realtimeClient || !sealed || sealed.limit !== limit) {
    return null
  }

  return (
    <RealtimeSubscriber
      sealedQuery={sealed.sealedQuery}
      limit={limit}
      onRows={onRows}
      onStatusChange={onStatusChange}
      onRegisterAwaitTxId={onRegisterAwaitTxId}
    />
  )
}

