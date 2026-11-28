import pg from 'pg'
import env from './env.js'
import logger from '../utils/logger.js'

const { Pool } = pg

function buildPoolConfig(connectionString, max = 10) {
  if (!connectionString) {
    return {
      host: env.db.host,
      port: env.db.port,
      database: env.db.name,
      user: env.db.user,
      password: env.db.password,
      ...(env.dbSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      max,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    }
  }

  const normalizedUrl = connectionString.replace(/sslmode=require\b/gi, 'sslmode=verify-full')
  const isRemote = !/localhost|127\.0\.0\.1/i.test(normalizedUrl)
  const hasExplicitSslMode = /sslmode=/i.test(normalizedUrl)
  const needsFallbackSsl = (env.dbSsl || isRemote) && !hasExplicitSslMode

  return {
    connectionString: normalizedUrl,
    ...(needsFallbackSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  }
}

export function createPool(connectionString = env.databaseUrl, max = 10) {
  const createdPool = new Pool(buildPoolConfig(connectionString, max))
  // Prevent unhandled error events from crashing the process when Neon compute scales to zero.
  createdPool.on('error', (error) => {
    logger.warn(`PostgreSQL idle client error: ${error.message}`)
  })
  return createdPool
}

export function createDirectPool() {
  return createPool(env.databaseUrlUnpooled || env.databaseUrl, 2)
}

export const pool = createPool(env.databaseUrl, 10)

export function isConnectionError(error) {
  if (!error) return false
  const codes = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', '57P01', '57P03', '3D000'])
  if (codes.has(error.code)) return true
  if (Array.isArray(error.errors)) {
    return error.errors.some((nested) => codes.has(nested?.code))
  }
  return /ECONNREFUSED|ENOTFOUND|Connection terminated|timeout/i.test(error.message ?? '')
}

export async function query(text, params) {
  return pool.query(text, params)
}

export async function checkDatabase() {
  try {
    const { rows } = await pool.query('SELECT 1 AS ok')
    return rows[0]?.ok === 1
  } catch {
    return false
  }
}

export async function closeDatabase() {
  await pool.end()
}
