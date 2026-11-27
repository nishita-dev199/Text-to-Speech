import env from '../config/env.js'
import ApiError from '../utils/ApiError.js'

export function createRateLimiter({ windowMs = env.rateLimit.windowMs, max = env.rateLimit.maxRequests } = {}) {
  const buckets = new Map()

  const cleanupTimer = setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) buckets.delete(key)
    }
  }, Math.max(windowMs, 30_000))
  cleanupTimer.unref()

  return (req, res, next) => {
    const now = Date.now()
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown'
    let entry = buckets.get(clientIp)

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs }
      buckets.set(clientIp, entry)
    }

    entry.count += 1
    const remaining = Math.max(0, max - entry.count)
    res.setHeader('X-RateLimit-Limit', String(max))
    res.setHeader('X-RateLimit-Remaining', String(remaining))

    if (entry.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
      res.setHeader('Retry-After', String(retryAfterSeconds))
      next(new ApiError(429, 'Too many requests. Please try again shortly.'))
      return
    }

    next()
  }
}

