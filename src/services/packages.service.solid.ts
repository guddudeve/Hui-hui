// ============================================================================
// PACKAGES SERVICE — the reactive install state + simulated registry actions
// (master-spec §9 "package management system", §12 state ownership).
// ----------------------------------------------------------------------------
// UI ← this service ← package-manager (pure) + storage core. The store object
// makes resolution reactive: toggling a package instantly re-renders every
// gated widget/section that reads `isEnabled`. Durability goes through the
// versioned storage area (delta:packages:install-state@v1), NOT the zustand
// store — package state is platform state, deliberately independent from user
// content so a store reset/migration can never strand widget gates.
//
// Resolution order honored on every read: shipped defaults → catalog → user
// deltas (persisted here). An update NEVER touches user overrides (the
// dashboard board, spans and settings are separate user-layer state).
// ============================================================================

import { createStore } from 'solid-js'
import { RUNTIME } from '@/platform/runtime'
import {
  manifestOf,
  resolvePackages,
  type InstallStateDelta,
  type ResolvedPackage,
} from '@/platform/packages/package-manager'
import { storageArea } from '@/platform/core/storage'
import { deltaBus } from '@/platform/core/event-bus'
import { logger } from '@/platform/core/logger'

const log = logger.scoped('packages-service')

const area = storageArea<InstallStateDelta>('packages:install-state', 1)

function compute(): ResolvedPackage[] {
  return resolvePackages(RUNTIME.version, area.get() ?? {})
}

/** Reactive install graph — read this in templates/memos, never cache it. */
export const [packages, setPackages] = createStore({
  resolved: compute(),
})

function commit(ids: string[]): void {
  setPackages((s) => {
    s.resolved = compute()
  })
  deltaBus.emit('packages:changed', { ids })
}

// --- Reads -------------------------------------------------------------------------

/** True when the package exists and is enabled (unknown ids: fail-open). */
export function isEnabled(packageId: string): boolean {
  return packages.resolved.find((p) => p.manifest.id === packageId)?.enabled ?? true
}

export function packageById(packageId: string): ResolvedPackage | null {
  return packages.resolved.find((p) => p.manifest.id === packageId) ?? null
}

export function updatesAvailable(): ResolvedPackage[] {
  return packages.resolved.filter((p) => p.updateAvailable && p.enabled && !p.manifest.locked)
}

/** Non-locked, non-runtime packages that DEPEND on the given one (toggle warnings). */
export function dependentsOf(packageId: string): ResolvedPackage[] {
  return packages.resolved.filter(
    (p) => !p.manifest.locked && p.manifest.id !== packageId && packageId in p.manifest.dependencies,
  )
}

// --- Actions (simulated local registry — no network, per spec §9) --------------------

export function setEnabled(packageId: string, on: boolean): boolean {
  const manifest = manifestOf(packageId)
  if (!manifest || manifest.locked) return false
  area.update((current) => ({ ...current, [packageId]: { ...(current?.[packageId] ?? {}), enabled: on } }))
  commit([packageId])
  log.info(`${packageId} ${on ? 'enabled' : 'disabled'}`)
  return true
}

/**
 * Apply the registry's latest version. Simulated install: the caller may show
 * a spinner for the returned delay; the commit itself is synchronous and safe.
 * Rollback metadata (previous version) is recorded; user overrides untouched.
 */
export async function applyUpdate(packageId: string): Promise<boolean> {
  const pkg = packageById(packageId)
  if (!pkg || !pkg.updateAvailable) return false
  await new Promise((r) => setTimeout(r, 600)) // simulated download/verify
  area.update((current) => {
    const prev = current?.[packageId] ?? {}
    return {
      ...current,
      [packageId]: {
        ...prev,
        version: pkg.manifest.latest,
        history: [pkg.version, ...(prev.history ?? [])],
        updatedAt: Date.now(),
      },
    }
  })
  commit([packageId])
  log.info(`${packageId} updated ${pkg.version} → ${pkg.manifest.latest}`)
  return true
}

/** Roll back to the previously installed version (one step of history). */
export function rollback(packageId: string): boolean {
  const pkg = packageById(packageId)
  if (!pkg || pkg.history.length === 0) return false
  area.update((current) => {
    const prev = current?.[packageId] ?? {}
    const [last, ...rest] = prev.history ?? []
    if (!last) return current ?? {}
    return { ...current, [packageId]: { ...prev, version: last, history: rest, updatedAt: Date.now() } }
  })
  commit([packageId])
  log.info(`${packageId} rolled back to ${pkg.history[0]}`)
  return true
}

/** Clear every user delta — back to shipped defaults (Settings danger zone). */
export function resetInstallState(): void {
  area.remove()
  commit([])
  log.info('package install state reset to shipped defaults')
}
