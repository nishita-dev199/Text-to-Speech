import { Router } from 'express'
import { clearSession, createSession, getSession } from '../controllers/auth.controller.js'

const router = Router()

router.get('/auth/session', getSession)
router.post('/auth/session', createSession)
router.post('/auth/logout', clearSession)

export default router

