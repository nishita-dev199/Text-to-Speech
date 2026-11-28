import { createRealtimeClient, nodePostgresParsers } from '@neon/realtime/client'
import { recordingsService } from './recordings.js'

const realtimeUrl = import.meta.env.VITE_NEON_REALTIME_URL?.trim() || ''

// One client per app so live query subscriptions share a single WebSocket connection.
export const realtimeClient = realtimeUrl
  ? createRealtimeClient({
      url: realtimeUrl,
      parsers: { ...nodePostgresParsers },
      logLevel: import.meta.env.DEV ? 'warn' : 'error',
    })
  : null

export function isRealtimeClientEnabled() {
  return Boolean(realtimeClient)
}

export async function fetchSealedRecordings(limit = 50) {
  const response = await recordingsService.getLiveQuery(limit)
  if (!response?.data?.capability) {
    throw new Error('Could not fetch sealed recordings query')
  }
  return response.data
}

