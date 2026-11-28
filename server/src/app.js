import cors from 'cors'
import express from 'express'
import env from './config/env.js'
import { createRateLimiter, errorHandler, notFound } from './middleware/index.js'
import routes from './routes/index.js'

const app = express()

app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use(cors({ origin: env.corsOrigin, credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true }))
app.get('/', (req, res) => {
  res.json({
    success: true,
    data: {
      service: 'speak-the-text-api',
      status: 'ok',
      health: '/api/health',
    },
  })
})
app.use('/api', createRateLimiter(), routes)

app.use(notFound)
app.use(errorHandler)

export default app
