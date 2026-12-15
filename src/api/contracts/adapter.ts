// ============================================================================
// API CONTRACTS — service/adapter boundary (master-spec §13).
// ----------------------------------------------------------------------------
// THE rule: `UI → Domain service → Adapter`.
// Components import domain services only. Services depend on interfaces
// declared here. Local mock adapters sit behind `ApiAdapter` (spec §13:
// "The UI must never import mock data directly").
// ============================================================================

import type { DeltaError } from '@/platform/core/errors'

/**
 * Uniform async-result envelope every service returns to the UI. Components
 * render `status` with dedicated branches — no scattered try/catch, and the
 * four spec-mandated states (loading / ready / empty / error) are explicit.
 */
export type ServiceResult<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'empty' }
  | { status: 'error'; error: DeltaError }

/** Narrow helper — true only for the ready variant. */
export function isReady<T>(result: ServiceResult<T>): result is { status: 'ready'; data: T } {
  return result.status === 'ready'
}

/**
 * A domain adapter. The `mode` field lets the settings UI and statusbar state
 * HONESTLY which implementation is serving data (spec §11E: "clearly identify
 * simulated data").
 */
export interface ApiAdapter {
  readonly id: string
  readonly mode: 'mock' | 'local-http' | 'cloud'
  /** Human label for diagnostics ("Local mock", "Delta local API", …). */
  readonly label: string
}

/** Base class mock adapters extend — flags `mode: 'mock'` by construction. */
export abstract class MockAdapter implements ApiAdapter {
  readonly mode = 'mock' as const
  abstract readonly id: string
  abstract readonly label: string
}
