import { Router } from 'express'
import env from '../config/env.js'
import { getLanguages, translate } from '../controllers/translate.controller.js'
import { createRateLimiter, requireAuth } from '../middleware/index.js'

const router = Router()
const translateRateLimiter = createRateLimiter({ max: Math.max(env.rateLimit.aiMaxRequests * 2, 60) })

router.get('/languages', getLanguages)
router.post('/translate', requireAuth, translateRateLimiter, translate)

export default router
