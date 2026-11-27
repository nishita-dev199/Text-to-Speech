import { API_BASE_URL } from '../utils/constants.js'

/**
 * Thin fetch wrapper for the Express API.
 * Supports both JSON payloads and FormData uploads.
 */
export async function apiRequest(path, { method = 'GET', body, headers, signal } = {}) {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  const requestHeaders = isFormData ? { ...headers } : { 'Content-Type': 'application/json', ...headers }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: requestHeaders,
    credentials: 'same-origin',
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    signal,
  })

  const payload = await response.json().catch(() => null)

  if (!response.ok) {
    const error = new Error(payload?.message ?? `Request failed with status ${response.status}`)
    error.status = response.status
    error.details = payload
    throw error
  }

  return payload
}
