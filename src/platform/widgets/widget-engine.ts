// ============================================================================
// WIDGET ENGINE — manifests, resolution and states (master-spec §8).
// ----------------------------------------------------------------------------
// Widgets are declarative packages. `definitions/widgets.json` supplies the
// manifest catalog (identity, owning package, span, mobile floor, version);
// the component registry (components/delta/widget-content/registry.ts) supplies
// the Solid implementation. This engine joins the two and answers the only
// questions renderers may ask:
//
//   manifestFor(type)  → the declarative manifest (or null ⇒ "missing widget")
//   componentFor(type) → the registered component (or null ⇒ "missing package")
//   spanClassFor(inst) → validated Tailwind classes for a placement
//   widgetStatus(type) → 'ok' | 'missing' — feeds placeholder tiles
//
// A widget whose OWNING PACKAGE is disabled resolves to component null by
// design: the enabled-check is injected by the caller (packagesService), so
// this engine stays free of service imports (dependency direction: engines are
// leaves). Renderers pass `enabled` down as a function.
//
// Lifecycle states (spec §8) map to render branches:
//   ok      → component renders inside its tile
//   missing → unknown type OR owning package disabled → glass placeholder tile
//   error   → component threw → <Errored> boundary inside the tile (PageRenderer)
// ============================================================================

import type { Component } from 'solid-js'
import widgetsJson from '@/data/definitions/widgets.json'
import { WIDGET_REGISTRY } from '@/components/widgets/registry'
import { widgetCatalogSchema, issueStrings } from '@/platform/schemas/definitions.schema'
import { ValidationError } from '@/platform/core/errors'
import { logger } from '@/platform/core/logger'
import { SPAN_CLASSES, isSpanToken, type SpanToken } from './spans'

const log = logger.scoped('widget-engine')

// --- Manifest catalog (validated ONCE at module load — fail fast) ---------------

export interface WidgetManifest {
  /** Registry key — also the WidgetState.type value used by the store. */
  type: string
  /** Owning package id (delta.widgets.<suite>). */
  package: string
  name: string
  description: string
  version: string
  span: SpanToken
  mobileMinH: number
  category: string
}

function loadManifests(): Record<string, WidgetManifest> {
  const parsed = widgetCatalogSchema.safeParse(widgetsJson)
  if (!parsed.success) {
    // A corrupt bundled definition is a build-time bug, not a runtime state —
    // throw loudly so it can never ship silently.
    throw new ValidationError('definitions/widgets.json failed schema validation', issueStrings(parsed.error))
  }
  const map: Record<string, WidgetManifest> = {}
  for (const w of parsed.data.widgets) {
    if (map[w.type]) {
      log.warn(`duplicate widget type "${w.type}" — last manifest wins`)
    }
    map[w.type] = { ...w, span: w.span as SpanToken }
  }
  return map
}

export const WIDGET_MANIFESTS: Readonly<Record<string, WidgetManifest>> = loadManifests()

// --- Lookups ---------------------------------------------------------------------

export function manifestFor(type: string): WidgetManifest | null {
  return WIDGET_MANIFESTS[type] ?? null
}

/**
 * The registered component for a widget type. `enabled` is an injected
 * package-enabled check (defaults to all-enabled) — when the owning package is
 * disabled the widget resolves to null and renderers show the placeholder.
 */
export function componentFor(type: string, enabled: (packageId: string) => boolean = () => true): Component | null {
  const manifest = manifestFor(type)
  if (!manifest) return null
  if (!enabled(manifest.package)) return null
  return WIDGET_REGISTRY[type]?.component ?? null
}

export type WidgetStatus = 'ok' | 'missing' | 'disabled'

export function widgetStatus(type: string, enabled: (packageId: string) => boolean = () => true): WidgetStatus {
  const manifest = manifestFor(type)
  if (!manifest) return 'missing'
  if (!enabled(manifest.package)) return 'disabled'
  return WIDGET_REGISTRY[type] ? 'ok' : 'missing'
}

// --- Placement geometry ------------------------------------------------------------

/** A widget placement as resolved for rendering (id + type + optional span override). */
export interface WidgetPlacement {
  id: string
  type: string
  /** Span-token override (validated through isSpanToken at use — store state
   *  is user data, so it arrives as a plain string). */
  span?: string
}

/** Validated Tailwind classes for a placement (manifest default + user override). */
export function spanClassFor(placement: WidgetPlacement): string {
  const override = placement.span && isSpanToken(placement.span) ? placement.span : null
  const token = override ?? manifestFor(placement.type)?.span ?? 'half-2r'
  return SPAN_CLASSES[token]
}

/** The EFFECTIVE span token for a placement (used by the Customize resizer). */
export function effectiveSpan(placement: WidgetPlacement): SpanToken {
  const override = placement.span && isSpanToken(placement.span) ? placement.span : null
  return override ?? manifestFor(placement.type)?.span ?? 'half-2r'
}

/** Mobile min-height floor (px) — below `sm` tiles size to content with this floor. */
export function mobileMinHFor(type: string): number {
  return manifestFor(type)?.mobileMinH ?? 200
}

/** Manifests grouped by owning package (the Settings package panel uses this). */
export function manifestsByPackage(): Record<string, WidgetManifest[]> {
  const byPackage: Record<string, WidgetManifest[]> = {}
  for (const manifest of Object.values(WIDGET_MANIFESTS)) {
    ;(byPackage[manifest.package] ??= []).push(manifest)
  }
  return byPackage
}
