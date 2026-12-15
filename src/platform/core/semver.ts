// ============================================================================
// PLATFORM CORE — semver utilities (master-spec §9 package management).
// ----------------------------------------------------------------------------
// A tiny, dependency-free semver implementation covering exactly what the
// package platform needs: parsing `major.minor.patch` (+ prerelease tag),
// ordering, and range matching for `^`, `~`, `>=`, `>`, `<=`, `<`, `=`, `*`.
// Deliberately NOT a full npm-semver clone — unsupported syntax throws
// CompatibilityError so manifests fail loudly at validation time instead of
// silently mis-resolving later.
// ============================================================================

import { CompatibilityError } from './errors'

export interface SemVer {
  major: number
  minor: number
  patch: number
  /** Prerelease tag ('' for stable releases) — sorts BEFORE the release. */
  prerelease: string
  raw: string
}

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/

export function parseSemver(input: string): SemVer {
  const match = SEMVER_RE.exec(input.trim())
  if (!match) throw new CompatibilityError(`Invalid semver string "${input}"`)
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? '',
    raw: input.trim(),
  }
}

/** -1 | 0 | 1 — prerelease tags sort before their own release. */
export function compareSemver(a: SemVer, b: SemVer): number {
  if (a.major !== b.major) return a.major < b.major ? -1 : 1
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1
  if (a.prerelease === b.prerelease) return 0
  if (a.prerelease === '') return 1 // 1.0.0 > 1.0.0-rc.1
  if (b.prerelease === '') return -1
  return a.prerelease < b.prerelease ? -1 : 1
}

export function semverEq(a: string, b: string): boolean {
  return compareSemver(parseSemver(a), parseSemver(b)) === 0
}

export function semverGt(a: string, b: string): boolean {
  return compareSemver(parseSemver(a), parseSemver(b)) > 0
}

/**
 * Range satisfaction. Supported: `*`, `1.2.3`, `=1.2.3`, `^1.2.3`, `~1.2.3`,
 * `>=1.2.3`, `>1.2.3`, `<=1.2.3`, `<1.2.3` and space-separated AND ranges
 * (`>=1.0.0 <2.0.0`).
 */
export function satisfies(version: string, range: string): boolean {
  const v = parseSemver(version)
  const parts = range.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) throw new CompatibilityError(`Empty version range "${range}"`)
  return parts.every((part) => {
    if (part === '*') return true
    const opMatch = /^(>=|<=|>|<|=|\^|~)?(.+)$/.exec(part)
    if (!opMatch) throw new CompatibilityError(`Unsupported version constraint "${part}"`)
    const op = opMatch[1] ?? '='
    // Group 2 is `.+` — always present when the regex matched.
    const bound = parseSemver(opMatch[2]!)
    const cmp = compareSemver(v, bound)
    switch (op) {
      case '=':
        return cmp === 0
      case '>':
        return cmp > 0
      case '>=':
        return cmp >= 0
      case '<':
        return cmp < 0
      case '<=':
        return cmp <= 0
      case '^': {
        // ^1.2.3 := >=1.2.3 <2.0.0 ; ^0.2.3 := >=0.2.3 <0.3.0 ; ^0.0.3 := =0.0.3
        if (v.major !== bound.major) return false
        if (v.major > 0) return cmp >= 0
        if (v.minor !== bound.minor) return false
        if (v.minor > 0) return cmp >= 0
        return cmp === 0
      }
      case '~': {
        // ~1.2.3 := >=1.2.3 <1.3.0
        if (v.major !== bound.major || v.minor !== bound.minor) return false
        return cmp >= 0
      }
      default:
        throw new CompatibilityError(`Unsupported version operator "${op}"`)
    }
  })
}

/** "Is `runtime` version compatible with a manifest requiring `range`?" */
export function runtimeCompatible(runtime: string, range: string): boolean {
  return satisfies(runtime, range)
}
