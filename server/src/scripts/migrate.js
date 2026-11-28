import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createDirectPool } from '../config/database.js'
import logger from '../utils/logger.js'

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const schemaPath = path.join(serverDir, 'db', 'schema.sql')

// Use Neon's direct (unpooled) connection string for schema migrations.
const migrationPool = createDirectPool()
const client = await migrationPool.connect()
try {
  await client.query('BEGIN')
  const schema = await readFile(schemaPath, 'utf8')
  await client.query(schema)
  await client.query('COMMIT')
  const { rows } = await client.query('SELECT 1 AS ok')
  logger.info(`Schema applied from ${path.relative(serverDir, schemaPath)}`)
  logger.info(`Database check: ${rows[0]?.ok === 1 ? 'ok' : 'failed'}`)
} catch (error) {
  await client.query('ROLLBACK')
  logger.error(`Migration failed: ${error.message}`)
  process.exitCode = 1
} finally {
  client.release()
  await migrationPool.end()
}
