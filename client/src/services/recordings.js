import { API_BASE_URL } from '../utils/constants.js'
import { apiRequest } from './api.js'

export const recordingsService = {
  getHealth: () => apiRequest('/health'),
  getSession: () => apiRequest('/auth/session'),
  getWsToken: () => apiRequest('/auth/ws-token'),
  unlockSession: (passcode) =>
    apiRequest('/auth/session', {
      method: 'POST',
      body: { passcode },
    }),
  list: (limit = 50) => apiRequest(`/recordings?limit=${limit}`),
  getLiveQuery: (limit = 50) => apiRequest('/recordings/live', { method: 'POST', body: { limit } }),
  getById: (id) => apiRequest(`/recordings/${id}`),
  create: (payload) => apiRequest('/recordings', { method: 'POST', body: payload }),
  remove: (id) => apiRequest(`/recordings/${id}`, { method: 'DELETE' }),
  translate: ({ text, sourceLanguage = 'auto', targetLanguage }, { signal } = {}) =>
    apiRequest('/translate', {
      method: 'POST',
      body: { text, sourceLanguage, targetLanguage },
      signal,
    }),
  audioUrl: (id) => `${API_BASE_URL}/recordings/${id}/audio`,
}
