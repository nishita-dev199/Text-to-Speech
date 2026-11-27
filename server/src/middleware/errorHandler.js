import logger from '../utils/logger.js'

export default function errorHandler(error, req, res, next) {
  const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500

  if (statusCode >= 500) logger.error(error)

  res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 ? 'Internal server error' : error.message,
    ...(statusCode < 500 && error.details ? { details: error.details } : {}),
  })
}
