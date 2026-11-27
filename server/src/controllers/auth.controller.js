import env from '../config/env.js'
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  isRequestAuthorized,
  verifyPasscode,
} from '../middleware/index.js'
import ApiError from '../utils/ApiError.js'
import asyncHandler from '../utils/asyncHandler.js'

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: env.nodeEnv === 'production',
  maxAge: 24 * 60 * 60 * 1000,
  path: '/',
}

export const getSession = asyncHandler(async (req, res) => {
  const requiresPasscode = Boolean(env.auth.accessKey)
  let authenticated = isRequestAuthorized(req)

  if (!authenticated && !requiresPasscode) {
    res.cookie(SESSION_COOKIE_NAME, createSessionToken(), cookieOptions)
    authenticated = true
  }

  res.json({
    success: true,
    data: {
      authenticated,
      requiresPasscode,
    },
  })
})

export const createSession = asyncHandler(async (req, res) => {
  const { passcode = '' } = req.body ?? {}
  if (!verifyPasscode(passcode)) {
    throw new ApiError(401, 'Invalid passcode.')
  }

  res.cookie(SESSION_COOKIE_NAME, createSessionToken(), cookieOptions)
  res.json({
    success: true,
    data: {
      authenticated: true,
      requiresPasscode: Boolean(env.auth.accessKey),
    },
  })
})

export const clearSession = asyncHandler(async (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' })
  res.json({
    success: true,
    data: {
      authenticated: false,
      requiresPasscode: Boolean(env.auth.accessKey),
    },
  })
})

export const getWsToken = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: {
      wsToken: createSessionToken(60_000),
    },
  })
})

