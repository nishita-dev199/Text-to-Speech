import ApiError from '../utils/ApiError.js'
import asyncHandler from '../utils/asyncHandler.js'

export default asyncHandler(async (req) => {
  throw new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`)
})
