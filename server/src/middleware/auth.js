import { createHmac, timingSafeEqual } from 'node:crypto'
import env from '../config/env.js'
import ApiError from '../utils/ApiError.js'

export const SESSION_COOKIE_NAME = 'stt_session'
const SESSION_TTL_MS = 24 * 60 * 60 * 1000

function signPayload(payloadB64) {
  return createHmac('sha256', env.auth.sessionSecret).update(payloadB64).digest('base64url')
}

export function createSessionToken(ttlMs = SESSION_TTL_MS) {
  const payload = Buffer.from(
    JSON.stringify({
      iat: Date.now(),
      exp: Date.now() + ttlMs,
    }),
  ).toString('base64url')
  const sig = signPayload(payload)
  return `${payload}.${sig}`
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return false
  const dotIndex = token.indexOf('.')
  if (dotIndex <= 0) return false

  const payload = token.slice(0, dotIndex)
  const providedSig = token.slice(dotIndex + 1)
  const expectedSig = signPayload(payload)

  const a = Buffer.from(providedSig)
  const b = Buffer.from(expectedSig)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return Number.isFinite(parsed?.exp) && parsed.exp > Date.now()
  } catch {
    return false
  }
}

export function parseCookies(cookieHeader = '') {
  const cookies = {}
  for (const part of String(cookieHeader || '').split(';')) {
    const eqIndex = part.indexOf('=')
    if (eqIndex <= 0) continue
    const name = part.slice(0, eqIndex).trim()
    const value = part.slice(eqIndex + 1).trim()
    if (name) {
      try {
        cookies[name] = decodeURIComponent(value)
      } catch {
        cookies[name] = value
      }
    }
  }
  return cookies
}

export function isRequestAuthorized(req) {
  const authHeader = String(req.headers?.authorization || '')
  if (authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim()
    if (verifySessionToken(bearerToken)) return true
    if (env.auth.accessKey) {
      const a = Buffer.from(bearerToken)
      const b = Buffer.from(env.auth.accessKey)
      if (a.length === b.length && timingSafeEqual(a, b)) return true
    }
  }

  const protocolHeader = String(req.headers?.['sec-websocket-protocol'] || '')
  if (protocolHeader) {
    const protocols = protocolHeader.split(',').map((item) => item.trim())
    if (protocols[0] === 'stt-auth' && verifySessionToken(protocols[1])) {
      return true
    }
  }

  const cookies = parseCookies(req.headers?.cookie)
  return verifySessionToken(cookies[SESSION_COOKIE_NAME])
}

export function verifyPasscode(passcode) {
  if (!env.auth.accessKey) return true
  if (typeof passcode !== 'string' || !passcode) return false
  const a = Buffer.from(passcode)
  const b = Buffer.from(env.auth.accessKey)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function requireAuth(req, res, next) {
  if (isRequestAuthorized(req)) {
    next()
    return
  }
  next(new ApiError(401, 'Authentication required.'))
}

