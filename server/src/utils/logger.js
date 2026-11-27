const prefix = (level) => `[${new Date().toISOString()}] [${level}]`

export const logger = {
  info: (...args) => console.log(prefix('info'), ...args),
  warn: (...args) => console.warn(prefix('warn'), ...args),
  error: (...args) => console.error(prefix('error'), ...args),
}

export default logger
