import pg from 'pg'
import env from './env.js'

const { Pool } = pg

const isRemoteDbUrl = Boolean(
  env.databaseUrl && !/localhost|127\.0\.0\.1/i.test(env.databaseUrl),
)
const useSsl = env.dbSsl || isRemoteDbUrl

const credentials = env.databaseUrl
  ? { connectionString: env.databaseUrl }
  : {
      host: env.db.host,
      port: env.db.port,
      database: env.db.name,
      user: env.db.user,
      password: env.db.password,
    }

export const pool = new Pool({
  ...credentials,
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
})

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
