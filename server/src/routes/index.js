import { Router } from 'express'
import authRoutes from './auth.routes.js'
import healthRoutes from './health.routes.js'
import recordingRoutes from './recording.routes.js'
import translateRoutes from './translate.routes.js'

const router = Router()

router.use(healthRoutes)
router.use(authRoutes)
router.use(recordingRoutes)
router.use(translateRoutes)

export default router
