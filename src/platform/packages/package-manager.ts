// ============================================================================
// PACKAGE MANAGER — catalog, compatibility, dependency resolution (master-spec §9).
// ----------------------------------------------------------------------------
// PURE module: the validated catalog plus the resolution math. Durable install
// state (versions, enabled flags, rollback history) lives in the reactive
// packages service (services/packages.service.svelte.ts) which persists through
// the storage core — this module never touches storage itself, so the
// resolution logic stays unit-testable and side-effect free.
//
// Simulated distribution (spec §9: "implement a simulated local package
// registry"): `definitions/packages.json` is the local registry. `latest`
// declares what the registry OFFERS; `version` is what ships installed. When
// latest > version the UI shows an update; applying it records the new version
// and preserves user overrides (the dashboard board, widget spans and settings
// are user-layer state — untouched by design).
// ============================================================================

import packagesJson from '@/data/definitions/packages.json'
import permissionsJson from '@/data/definitions/permissions.json'
import {
  issueStrings,
  packageCatalogSchema,
  permissionsSchema,
} from '@/platform/schemas/definitions.schema'
import { ValidationError } from '@/platform/core/errors'
import { logger } from '@/platform/core/logger'
import { runtimeCompatible, semverGt } from '@/platform/core/semver'

const log = logger.scoped('package-manager')

// --- Catalog + permission registry (validated once at load) --------------------------

export interface PackageManifest {
  id: string
  name: string
  description: string
  category: 'runtime' | 'widgets' | 'sections' | 'themes'
  /** The version that SHIPS installed. */
  version: string
  /** The version the local registry offers (≥ version ⇒ update available). */
  latest: string
  /** Semver range of runtime this package requires. */
  runtime: string
  dependencies: Record<string, string>
  permissions: string[]
  /** Locked packages (runtime, theme) can never be disabled. */
  locked?: boolean
  releaseNotes?: string
}

function loadCatalog(): PackageManifest[] {
  const pkgs = packageCatalogSchema.safeParse(packagesJson)
  if (!pkgs.success) {
    throw new ValidationError('definitions/packages.json failed schema validation', issueStrings(pkgs.error))
  }
  const perms = permissionsSchema.safeParse(permissionsJson)
  if (!perms.success) {
    throw new ValidationError('definitions/permissions.json failed schema validation', issueStrings(perms.error))
  }
  const knownPermissions = new Set(perms.data.permissions.map((p) => p.id))
  // Cross-file validation: every declared permission must exist in the registry.
  for (const pkg of pkgs.data.packages) {
    for (const perm of pkg.permissions) {
      if (!knownPermissions.has(perm)) {
        log.warn(`package ${pkg.id} declares unknown permission "${perm}"`)
      }
    }
  }
  const ids = new Set(pkgs.data.packages.map((p) => p.id))
  // Cross-file validation: every dependency must reference a catalog package.
  for (const pkg of pkgs.data.packages) {
    for (const dep of Object.keys(pkg.dependencies)) {
      if (!ids.has(dep)) log.warn(`package ${pkg.id} depends on unknown package "${dep}"`)
    }
  }
  return pkgs.data.packages as PackageManifest[]
}

export const PACKAGE_CATALOG: readonly PackageManifest[] = loadCatalog()

export const PERMISSION_CATALOG = permissionsSchema.parse(permissionsJson).permissions

export function manifestOf(packageId: string): PackageManifest | null {
  return PACKAGE_CATALOG.find((p) => p.id === packageId) ?? null
}

// --- Resolution ------------------------------------------------------------------------

export type PackageProblemCode = 'missing-dependency' | 'disabled-dependency' | 'incompatible-runtime' | 'unknown-package'

export interface PackageProblem {
  packageId: string
  code: PackageProblemCode
  message: string
  dependencyId?: string
}

export interface ResolvedPackage {
  manifest: PackageManifest
  /** Effective version (user-installed override or shipped default). */
  version: string
  enabled: boolean
  /** Version history newest-first (rollback metadata). */
  history: string[]
  updateAvailable: boolean
  problems: PackageProblem[]
}

export interface InstallStateDelta {
  /** Per-package durable state; absent ⇒ shipped defaults apply. */
  [packageId: string]: {
    version?: string
    enabled?: boolean
    history?: string[]
    updatedAt?: number
  }
}

/**
 * Resolve the full install graph. `runtimeVersion` comes from
 * definitions/application.json; deltas are the persisted user layer.
 * Problems are collected (never thrown) — the UI surfaces them as warnings
 * and the engines degrade (disabled packages ⇒ placeholder tiles/sections).
 */
export function resolvePackages(runtimeVersion: string, deltas: InstallStateDelta): ResolvedPackage[] {
  const byId = new Map(PACKAGE_CATALOG.map((p) => [p.id, p]))
  const resolved: ResolvedPackage[] = []

  for (const manifest of PACKAGE_CATALOG) {
    const delta = deltas[manifest.id] ?? {}
    const version = delta.version ?? manifest.version
    const enabled = manifest.locked ? true : (delta.enabled ?? true)
    const history = delta.history ?? []
    const problems: PackageProblem[] = []

    if (!runtimeCompatible(runtimeVersion, manifest.runtime)) {
      problems.push({
        packageId: manifest.id,
        code: 'incompatible-runtime',
        message: `requires runtime ${manifest.runtime} (running ${runtimeVersion})`,
      })
    }
    for (const [depId, range] of Object.entries(manifest.dependencies)) {
      const dep = byId.get(depId)
      if (!dep) {
        problems.push({
          packageId: manifest.id,
          code: 'missing-dependency',
          message: `dependency "${depId}" is not in the catalog`,
          dependencyId: depId,
        })
        continue
      }
      const depDelta = deltas[depId] ?? {}
      const depVersion = depDelta.version ?? dep.version
      const depEnabled = dep.locked ? true : (depDelta.enabled ?? true)
      if (!depEnabled) {
        problems.push({
          packageId: manifest.id,
          code: 'disabled-dependency',
          message: `dependency "${dep.name}" is disabled`,
          dependencyId: depId,
        })
      } else if (!runtimeCompatible(depVersion, range)) {
        problems.push({
          packageId: manifest.id,
          code: 'missing-dependency',
          message: `requires "${dep.name}" ${range} (installed ${depVersion})`,
          dependencyId: depId,
        })
      }
    }

    resolved.push({
      manifest,
      version,
      enabled,
      history,
      updateAvailable: semverGt(manifest.latest, version),
      problems,
    })
  }
  return resolved
}

/** Simple stats for the statusbar / settings header. */
export function catalogStats(resolved: ResolvedPackage[]): {
  total: number
  enabled: number
  updates: number
  problems: number
} {
  return {
    total: resolved.length,
    enabled: resolved.filter((p) => p.enabled).length,
    updates: resolved.filter((p) => p.updateAvailable && p.enabled).length,
    problems: resolved.filter((p) => p.problems.length > 0).length,
  }
}
