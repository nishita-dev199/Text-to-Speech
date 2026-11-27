import app from './app.js'
import { checkDatabase, closeDatabase } from './config/database.js'
import env from './config/env.js'
import { attachLiveTranscribeWebSocket, isGeminiConfigured } from './services/index.js'
import logger from './utils/logger.js'

const server = app.listen(env.port, async () => {
  logger.info(`API listening on http://localhost:${env.port}`)
  logger.info(
    `Gemini 3.5: ${isGeminiConfigured() ? `enabled (${env.gemini.transcribeModel} / ${env.gemini.liveTranscribeModel})` : 'GEMINI_API_KEY not set'}`,
  )


  try {
    const ok = await checkDatabase()
    logger.info(`Database ${ok ? 'connected' : env.localStoreFallback ? 'unavailable (using local JSON fallback)' : 'check failed'}`)
  } catch (error) {
    logger.warn(`Database unavailable: ${error.message}`)
  }
})

attachLiveTranscribeWebSocket(server)

async function shutdown(signal) {
  logger.info(`${signal} received — shutting down`)
  server.close(async () => {
    await closeDatabase()
    process.exit(0)
  })
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
