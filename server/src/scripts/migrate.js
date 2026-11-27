import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkDatabase, closeDatabase, pool, query } from '../config/database.js'
import logger from '../utils/logger.js'

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const schemaPath = path.join(serverDir, 'db', 'schema.sql')

const client = await pool.connect()
try {
  await client.query('BEGIN')
  const schema = await readFile(schemaPath, 'utf8')
  await client.query(schema)
  await client.query('COMMIT')
  logger.info(`Schema applied from ${path.relative(serverDir, schemaPath)}`)
  logger.info(`Database check: ${(await checkDatabase()) ? 'ok' : 'failed'}`)
} catch (error) {
  await client.query('ROLLBACK')
  logger.error(`Migration failed: ${error.message}`)
  process.exitCode = 1
} finally {
  client.release()
  await closeDatabase()
}
