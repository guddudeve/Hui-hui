// ============================================================================
// PLATFORM CORE — logging abstraction (master-spec §4B "logger").
// ----------------------------------------------------------------------------
// One ring buffer + DEV console output. Modules request scoped loggers
// (`logger.scoped('page-engine')`); the platform never calls console.* directly
// so output can be redirected at a single point. The ring keeps the last 200
// entries for the diagnostics view and for bug reports — errors thrown by
// engines are automatically captured here.
// ============================================================================

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogEntry {
  at: number // epoch ms
  level: LogLevel
  scope: string
  message: string
  data?: unknown
}

const RING_LIMIT = 200
const ring: LogEntry[] = []

function record(level: LogLevel, scope: string, message: string, data?: unknown): void {
  const entry: LogEntry = { at: Date.now(), level, scope, message, data }
  ring.push(entry)
  if (ring.length > RING_LIMIT) ring.shift()
  // Console output is DEV-only — production stays silent unless it's an error.
  if (import.meta.env.DEV || level === 'error') {
    const fn = level === 'debug' ? console.debug : level === 'error' ? console.error : console[level]
    if (data !== undefined) fn(`[delta:${scope}] ${message}`, data)
    else fn(`[delta:${scope}] ${message}`)
  }
}

export const logger = {
  /** Read-only snapshot of the recent log ring (diagnostics UI / QA). */
  entries(): readonly LogEntry[] {
    return ring
  },
  scoped(scope: string) {
    return {
      debug: (message: string, data?: unknown) => record('debug', scope, message, data),
      info: (message: string, data?: unknown) => record('info', scope, message, data),
      warn: (message: string, data?: unknown) => record('warn', scope, message, data),
      error: (message: string, data?: unknown) => record('error', scope, message, data),
    }
  },
}

export type ScopedLogger = ReturnType<typeof logger.scoped>
