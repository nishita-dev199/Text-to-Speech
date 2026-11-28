import { Router } from 'express'
import env from '../config/env.js'
import {
  createRecording,
  deleteRecording,
  getRecording,
  getRecordingAudio,
  getRecordingsLiveQuery,
  listRecordings,
} from '../controllers/recording.controller.js'
import { createRateLimiter, requireAuth, uploadSingleAudio } from '../middleware/index.js'

const router = Router()
const aiRateLimiter = createRateLimiter({ max: env.rateLimit.aiMaxRequests })

router.use('/recordings', requireAuth)
router.get('/recordings', listRecordings)
router.post('/recordings/live', getRecordingsLiveQuery)
router.get('/recordings/:id', getRecording)
router.get('/recordings/:id/audio', getRecordingAudio)
router.post('/recordings', aiRateLimiter, uploadSingleAudio, createRecording)
router.delete('/recordings/:id', deleteRecording)

export default router
