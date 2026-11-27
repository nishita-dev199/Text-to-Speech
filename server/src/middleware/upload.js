import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import multer from 'multer'
import env from '../config/env.js'
import ApiError from '../utils/ApiError.js'

const ALLOWED_EXTENSIONS = new Set(['.mp3', '.wav', '.webm', '.ogg', '.oga', '.m4a', '.mp4', '.flac', '.aac', '.opus'])

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    mkdirSync(env.uploadDir, { recursive: true })
    cb(null, env.uploadDir)
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase()
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.webm'
    cb(null, `${randomUUID()}${safeExt}`)
  },
})

function fileFilter(req, file, cb) {
  const mime = String(file.mimetype || '').toLowerCase()
  const ext = path.extname(file.originalname || '').toLowerCase()
  const allowedMime =
    mime.startsWith('audio/') || mime === 'video/webm' || mime === 'application/ogg' || mime === 'application/octet-stream'

  if (allowedMime || ALLOWED_EXTENSIONS.has(ext)) {
    cb(null, true)
    return
  }

  cb(new ApiError(400, `Unsupported audio format: ${file.mimetype || ext || 'unknown'}`))
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.maxUploadBytes,
  },
})

export const uploadSingleAudio = (req, res, next) => {
  upload.single('audio')(req, res, (err) => {
    if (!err) {
      next()
      return
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(new ApiError(413, `Audio file exceeds the ${Math.round(env.maxUploadBytes / (1024 * 1024))} MB limit.`))
        return
      }
      next(new ApiError(400, err.message))
      return
    }
    next(err)
  })
}

