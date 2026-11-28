import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'

const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'stt-test-'))
process.env.LOCAL_STORE_FALLBACK = 'true'
process.env.DATABASE_URL = ''
process.env.DATABASE_URL_UNPOOLED = ''
process.env.NEON_REALTIME_SECRET = `nrt_live_1${crypto.randomBytes(32).toString('base64url')}`
process.env.DB_HOST = '127.0.0.1'
process.env.DB_PORT = '1'
process.env.UPLOAD_DIR = path.join(tempRoot, 'uploads')
process.env.DATA_DIR = path.join(tempRoot, 'data')
process.env.GEMINI_API_KEY = ''
process.env.APP_ACCESS_KEY = ''

const { default: app } = await import('../src/app.js')
const { resolveBcp47, getLanguageName } = await import('../src/config/languages.js')
const { closeDatabase } = await import('../src/config/database.js')
const { createRateLimiter, errorHandler, isRequestAuthorized } = await import('../src/middleware/index.js')

let server
let baseUrl
let sessionCookie = ''

before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      baseUrl = `http://127.0.0.1:${port}`
      resolve()
    })
    server.on('error', reject)
  })
})

after(async () => {
  await new Promise((resolve) => server.close(resolve))
  await closeDatabase().catch(() => {})
  await rm(tempRoot, { recursive: true, force: true })
})

describe('Multilingual config helpers', () => {
  it('resolves auto and BCP-47 language codes', () => {
    assert.equal(resolveBcp47('auto'), null)
    assert.equal(resolveBcp47('en'), 'en-US')
    assert.equal(resolveBcp47('hi'), 'hi-IN')
    assert.equal(resolveBcp47('ja'), 'ja-JP')
    assert.equal(getLanguageName('hi'), 'हिन्दी (Hindi)')
  })
})

describe('Security middleware', () => {
  it('masks 500 errors even in development mode', () => {
    let payload = null
    let code = 0
    const res = {
      status(statusCode) {
        code = statusCode
        return this
      },
      json(body) {
        payload = body
      },
    }
    errorHandler(new Error('secret db string'), {}, res, () => {})
    assert.equal(code, 500)
    assert.equal(payload.message, 'Internal server error')
  })

  it('enforces rate limit with 429 status', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2 })
    const headers = {}
    const req = { ip: '127.0.0.99' }
    const res = { setHeader: (k, v) => { headers[k] = v } }
    const results = []
    for (let i = 0; i < 3; i += 1) {
      limiter(req, res, (err) => results.push(err ?? null))
    }
    assert.equal(results[0], null)
    assert.equal(results[1], null)
    assert.equal(results[2]?.statusCode, 429)
    assert.ok(headers['Retry-After'])
  })
})

describe('API endpoints', () => {
  it('GET / returns API service status', async () => {
    const res = await fetch(`${baseUrl}/`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.success, true)
    assert.equal(body.data.service, 'speak-the-text-api')
    assert.equal(body.data.status, 'ok')
  })

  it('GET /api/health returns minimal status without exposing models or db mode', async () => {
    const res = await fetch(`${baseUrl}/api/health`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.success, true)
    assert.equal(body.data.status, 'ok')
    assert.equal(typeof body.data.geminiConfigured, 'boolean')
    assert.equal(body.data.models, undefined)
    assert.equal(body.data.database, undefined)
  })

  it('blocks unauthenticated requests and issues HttpOnly session cookie', async () => {
    const unauthRes = await fetch(`${baseUrl}/api/recordings`)
    assert.equal(unauthRes.status, 401)

    const unauthTranslate = await fetch(`${baseUrl}/api/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello', targetLanguage: 'hi' }),
    })
    assert.equal(unauthTranslate.status, 401)

    const sessionRes = await fetch(`${baseUrl}/api/auth/session`)
    assert.equal(sessionRes.status, 200)
    const setCookie = sessionRes.headers.get('set-cookie') || ''
    assert.ok(setCookie.includes('stt_session='))
    assert.ok(/HttpOnly/i.test(setCookie))
    sessionCookie = setCookie.split(';')[0]
  })

  it('POST /api/recordings validates empty payload', async () => {
    const res = await fetch(`${baseUrl}/api/recordings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({}),
    })
    assert.equal(res.status, 400)
  })

  it('GET /api/recordings/:id rejects invalid UUID format', async () => {
    const res = await fetch(`${baseUrl}/api/recordings/not-a-uuid`, {
      headers: { Cookie: sessionCookie },
    })
    assert.equal(res.status, 400)
  })

  it('creates, lists, fetches, and deletes without exposing storage_path or provider', async () => {
    const createRes = await fetch(`${baseUrl}/api/recordings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        title: 'Multilingual test',
        language: 'en',
        targetLanguage: 'hi',
        transcriptText: 'Hello world',
        translatedText: 'नमस्ते दुनिया',
        durationSeconds: 4,
      }),
    })
    assert.equal(createRes.status, 201)
    const created = (await createRes.json()).data
    assert.ok(created.id)
    assert.equal(created.transcript_text, 'Hello world')
    assert.equal(created.translated_text, 'नमस्ते दुनिया')
    assert.equal(created.storage_path, undefined)
    assert.equal(created.provider, undefined)
    assert.equal(created.original_filename, undefined)

    const listRes = await fetch(`${baseUrl}/api/recordings`, {
      headers: { Cookie: sessionCookie },
    })
    assert.equal(listRes.status, 200)
    const list = (await listRes.json()).data
    const listed = list.find((item) => item.id === created.id)
    assert.ok(listed)
    assert.equal(listed.storage_path, undefined)
    assert.equal(listed.provider, undefined)

    const getRes = await fetch(`${baseUrl}/api/recordings/${created.id}`, {
      headers: { Cookie: sessionCookie },
    })
    assert.equal(getRes.status, 200)
    const fetched = (await getRes.json()).data
    assert.equal(fetched.id, created.id)
    assert.equal(fetched.storage_path, undefined)
    assert.equal(fetched.provider, undefined)

    const delRes = await fetch(`${baseUrl}/api/recordings/${created.id}`, {
      method: 'DELETE',
      headers: { Cookie: sessionCookie },
    })
    assert.equal(delRes.status, 200)

    const afterDelRes = await fetch(`${baseUrl}/api/recordings/${created.id}`, {
      headers: { Cookie: sessionCookie },
    })
    assert.equal(afterDelRes.status, 404)
  })

  it('POST /api/translate validates input and hides key name when unconfigured', async () => {
    const badRes = await fetch(`${baseUrl}/api/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({ text: 'Hello' }),
    })
    assert.equal(badRes.status, 400)

    const noKeyRes = await fetch(`${baseUrl}/api/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({ text: 'Hello', sourceLanguage: 'en', targetLanguage: 'hi' }),
    })
    assert.equal(noKeyRes.status, 503)
    const noKeyBody = await noKeyRes.json()
    assert.equal(/GEMINI_API_KEY/i.test(noKeyBody.message), false)
  })

  it('GET /api/auth/ws-token requires auth and issues a valid WebSocket protocol token', async () => {
    const unauthWsToken = await fetch(`${baseUrl}/api/auth/ws-token`)
    assert.equal(unauthWsToken.status, 401)

    const tokenRes = await fetch(`${baseUrl}/api/auth/ws-token`, {
      headers: { Cookie: sessionCookie },
    })
    assert.equal(tokenRes.status, 200)
    const wsToken = (await tokenRes.json()).data?.wsToken
    assert.ok(wsToken)

    assert.equal(
      isRequestAuthorized({ headers: { 'sec-websocket-protocol': `stt-auth, ${wsToken}` } }),
      true,
    )
    assert.equal(
      isRequestAuthorized({ headers: { 'sec-websocket-protocol': 'stt-auth, invalid.token' } }),
      false,
    )
  })

  it('POST /api/recordings/live requires auth and returns a sealed live query', async () => {
    const unauthRes = await fetch(`${baseUrl}/api/recordings/live`, { method: 'POST' })
    assert.equal(unauthRes.status, 401)

    const liveRes = await fetch(`${baseUrl}/api/recordings/live`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({ limit: 25 }),
    })
    assert.equal(liveRes.status, 200)
    const liveBody = await liveRes.json()
    assert.equal(liveBody.success, true)
    assert.equal(typeof liveBody.data?.capability, 'string')
    assert.ok(liveBody.data.capability.length > 0)
    assert.equal(typeof liveBody.data?.expiresAt, 'number')
    assert.equal(typeof liveBody.data?.queryFingerprint, 'string')
  })
})
