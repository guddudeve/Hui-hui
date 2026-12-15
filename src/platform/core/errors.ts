// ============================================================================
// PLATFORM CORE — error taxonomy (master-spec §19 "Error handling and security").
// ----------------------------------------------------------------------------
// Every platform layer (page engine, widget engine, package manager, service
// adapters) throws DeltaError subclasses instead of bare Error/strings, so UI
// error states can branch on `code` and render precise, actionable messages.
// Contracts (src/lib/api/contracts) re-export these codes so UI error states
// branch on one shared taxonomy.
// ============================================================================

export type DeltaErrorCode =
  | 'VALIDATION' // a JSON definition / config failed its zod schema
  | 'NOT_FOUND' // requested page / widget / package / entity does not exist
  | 'COMPATIBILITY' // runtime or dependency version out of range
  | 'CAPABILITY' // provider does not support the requested operation
  | 'DEPENDENCY' // a required package dependency is missing or disabled
  | 'STORAGE' // localStorage unavailable / quota exceeded / corrupt payload
  | 'RUNTIME' // catch-all engine/runtime failure

/** Base class for all platform errors. `code` drives UI error-state branching. */
export class DeltaError extends Error {
  readonly code: DeltaErrorCode
  /** Optional structured context (schema path, package id, …) for diagnostics. */
  readonly details?: Record<string, unknown>

  constructor(code: DeltaErrorCode, message: string, details?: Record<string, unknown>) {
    super(message)
    this.name = 'DeltaError'
    this.code = code
    this.details = details
  }
}

/** A declarative definition (page / widget / package JSON) failed validation. */
export class ValidationError extends DeltaError {
  readonly issues: string[]

  constructor(message: string, issues: string[] = []) {
    super('VALIDATION', message, { issues })
    this.name = 'ValidationError'
    this.issues = issues
  }
}

/** Looked-up resource does not exist (missing widget, unknown package, …). */
export class NotFoundError extends DeltaError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('NOT_FOUND', message, details)
    this.name = 'NotFoundError'
  }
}

/** Runtime / dependency version outside the declared compatibility range. */
export class CompatibilityError extends DeltaError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('COMPATIBILITY', message, details)
    this.name = 'CompatibilityError'
  }
}

/** The provider adapter lacks the capability this call requires. */
export class CapabilityError extends DeltaError {
  constructor(capability: string, provider: string) {
    super('CAPABILITY', `${provider} does not support "${capability}"`, { capability, provider })
    this.name = 'CapabilityError'
  }
}

/** Dependency resolution failed (missing or disabled dependency package). */
export class DependencyError extends DeltaError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('DEPENDENCY', message, details)
    this.name = 'DependencyError'
  }
}

/** Storage layer failure (quota, serialization, unavailable localStorage). */
export class StorageError extends DeltaError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('STORAGE', message, details)
    this.name = 'StorageError'
  }
}
