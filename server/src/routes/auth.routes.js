import { Router } from 'express'
import { clearSession, createSession, getSession, getWsToken } from '../controllers/auth.controller.js'
import { requireAuth } from '../middleware/index.js'

const router = Router()

router.get('/auth/session', getSession)
router.post('/auth/session', createSession)
router.post('/auth/logout', clearSession)
router.get('/auth/ws-token', requireAuth, getWsToken)

export default router
