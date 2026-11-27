import { Router } from 'express'
import env from '../config/env.js'
import { getLanguages, translate } from '../controllers/translate.controller.js'
import { createRateLimiter, requireAuth } from '../middleware/index.js'

const router = Router()
const aiRateLimiter = createRateLimiter({ max: env.rateLimit.aiMaxRequests })

router.get('/languages', getLanguages)
router.post('/translate', requireAuth, aiRateLimiter, translate)

export default router
