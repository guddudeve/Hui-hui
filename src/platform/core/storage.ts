// ============================================================================
// PLATFORM CORE — versioned, namespaced persistence (master-spec §12).
// ----------------------------------------------------------------------------
// Components and services NEVER touch localStorage directly. Each domain
// requests a typed `StorageArea` keyed `delta:<area>@<version>`. Versioning is
// per-area (not one global blob) so a single domain can migrate independently,
// and a failure in one area cannot corrupt others.
//
// Resilience (spec §19 "Storage failures"): when localStorage is unavailable
// (quota exceeded, privacy mode, SSR/prerender pass) the area transparently
// falls back to an in-memory Map — reads/writes keep working for the session,
// `persisted` reports the degradation, and a warn is logged exactly once.
// ============================================================================

import { logger } from './logger'

const log = logger.scoped('storage')

const NS = 'delta'
const memoryFallback = new Map<string, string>()
let localStorageOk: boolean | null = null
let warnedFallback = false

function rawGet(key: string): string | null {
  try {
    if (localStorageOk !== false) return localStorage.getItem(key)
  } catch {
    enableFallback()
  }
  return memoryFallback.get(key) ?? null
}

function rawSet(key: string, value: string): void {
  try {
    if (localStorageOk !== false) {
      localStorage.setItem(key, value)
      return
    }
  } catch {
    enableFallback()
  }
  memoryFallback.set(key, value)
}

function rawRemove(key: string): void {
  try {
    if (localStorageOk !== false) localStorage.removeItem(key)
  } catch {
    enableFallback()
  }
  memoryFallback.delete(key)
}

function enableFallback(): void {
  localStorageOk = false
  if (!warnedFallback) {
    warnedFallback = true
    log.warn('localStorage unavailable — persisting to memory for this session only')
  }
}

export interface StorageArea<T> {
  /** Full namespaced key (`delta:<key>@v<version>`). */
  readonly key: string
  get(): T | null
  set(value: T): void
  /** Read-modify-write with a null-safe transformer (receives current or null). */
  update(transform: (current: T | null) => T): T
  remove(): void
  /** False when this area is currently living in the memory fallback. */
  readonly persisted: boolean
}

export interface StorageAreaOptions<T> {
  /**
   * Migration hook: given the previous version's payload, produce the current
   * shape (or null to discard). Only runs when a stored payload exists whose
   * version is older than the area's current version.
   */
  migrate?: (previous: unknown, fromVersion: number) => T | null
}

export function storageArea<T>(key: string, version: number, options: StorageAreaOptions<T> = {}): StorageArea<T> {
  const fullKey = `${NS}:${key}@v${version}`

  function read(): T | null {
    const raw = rawGet(fullKey)
    if (raw !== null) {
      try {
        return JSON.parse(raw) as T
      } catch {
        log.error(`corrupt payload at ${fullKey} — discarding`, { key: fullKey })
        rawRemove(fullKey)
        return null
      }
    }
    // Migration pass: newest legacy version wins, older payloads are cleaned.
    for (let v = version - 1; v >= 1; v--) {
      const legacyKey = `${NS}:${key}@v${v}`
      const legacyRaw = rawGet(legacyKey)
      if (legacyRaw === null) continue
      let migrated: T | null = null
      try {
        migrated = options.migrate ? options.migrate(JSON.parse(legacyRaw), v) : (JSON.parse(legacyRaw) as T)
      } catch {
        log.warn(`failed to migrate ${legacyKey} — discarding`)
      }
      rawRemove(legacyKey)
      if (migrated !== null) {
        write(migrated)
        return migrated
      }
    }
    return null
  }

  function write(value: T): void {
    try {
      rawSet(fullKey, JSON.stringify(value))
    } catch (err) {
      log.error(`write failed for ${fullKey}`, err)
    }
  }

  return {
    key: fullKey,
    get: read,
    set: write,
    update(transform) {
      const next = transform(read())
      write(next)
      return next
    },
    remove: () => rawRemove(fullKey),
    get persisted() {
      return localStorageOk !== false
    },
  }
}

/** QA/diagnostics: total bytes this app occupies in localStorage (0 if down). */
export function storageFootprint(): number {
  if (localStorageOk === false) return 0
  try {
    let bytes = 0
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith(`${NS}:`)) bytes += (localStorage.getItem(k)?.length ?? 0) + k.length
    }
    return bytes
  } catch {
    return 0
  }
}
