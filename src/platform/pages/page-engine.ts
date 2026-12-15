// ============================================================================
// PAGE ENGINE — declarative page definitions (master-spec §7).
// ----------------------------------------------------------------------------
// Pages are JSON. This engine loads + validates a definition, resolves its
// widget placements, and computes the EFFECTIVE board with the spec §9
// resolution order:
//
//     1. Core defaults      — definitions/pages/<page>.json (what ships)
//     2. Package definitions — widget manifests (span defaults per type)
//     3. User overrides      — the persisted store board (Playground edits,
//                              in-page Customize moves/resizes/hides)
//
// The user layer WINS whenever it diverges from the core default board (so a
// package update can never silently overwrite user customizations — spec §9).
// When it is identical (fresh install, or after "Reset to defaults") the page
// renders straight from the JSON definition.
//
// Graceful degradation (spec §7): unknown widget types are KEPT as placements
// with status 'missing' (placeholder tiles) — a page definition referencing a
// widget from a not-yet-installed package degrades, never crashes.
// ============================================================================

import dashboardJson from '@/data/definitions/pages/dashboard.json'
import {
  issueStrings,
  pageDefinitionSchema,
  type PageDefinitionInput,
} from '@/platform/schemas/definitions.schema'
import { ValidationError } from '@/platform/core/errors'
import { logger } from '@/platform/core/logger'
import { deltaBus } from '@/platform/core/event-bus'
import { manifestFor, type WidgetPlacement } from '@/platform/widgets/widget-engine'

const log = logger.scoped('page-engine')

// --- Validated types ----------------------------------------------------------------

export interface PageLayout {
  type: 'grid'
  columns: number
  mobileColumns: number
  gap: 'gap-3' | 'gap-4' | 'gap-5'
  rowUnitPx: number
  dense: boolean
}

export interface PageRegion {
  id: string
  title?: string
  widgets: WidgetPlacement[]
}

export interface PageDefinition {
  id: string
  version: string
  title: string
  runtime: string
  permissions: string[]
  layout: PageLayout
  regions: PageRegion[]
  /** Types referenced but not in the manifest catalog (diagnostics + placeholders). */
  unknownTypes: string[]
}

// --- Load + validate -------------------------------------------------------------------

export function loadPageDefinition(json: unknown, source: string): PageDefinition {
  const parsed = pageDefinitionSchema.safeParse(json)
  if (!parsed.success) {
    throw new ValidationError(`${source} failed page-definition validation`, issueStrings(parsed.error))
  }
  const data = parsed.data as PageDefinitionInput
  const unknownTypes = new Set<string>()
  for (const region of data.regions) {
    for (const widget of region.widgets) {
      if (!manifestFor(widget.type)) unknownTypes.add(widget.type)
    }
  }
  if (unknownTypes.size > 0) {
    log.warn(`${source}: ${[...unknownTypes].join(', ')} have no manifest — rendering placeholders`)
  }
  const definition: PageDefinition = {
    ...data,
    layout: { ...data.layout, gap: data.layout.gap as PageLayout['gap'] },
    regions: data.regions.map((region) => ({
      ...region,
      widgets: region.widgets.map((w) => ({ ...w, span: w.span as WidgetPlacement['span'] })),
    })),
    unknownTypes: [...unknownTypes],
  }
  deltaBus.emit('page:loaded', { pageId: definition.id, widgetCount: definition.regions.reduce((n, r) => n + r.widgets.length, 0) })
  return definition
}

// --- The dashboard definition (bundled core default) -------------------------------------

export const dashboardPage: PageDefinition = loadPageDefinition(dashboardJson, 'definitions/pages/dashboard.json')

/** The core-default placements in board order (region by region). */
export function defaultBoard(page: PageDefinition): WidgetPlacement[] {
  return page.regions.flatMap((region) => region.widgets)
}

// --- Effective board: core defaults ⇄ user overrides ---------------------------------------

/**
 * Compute the board that should render.
 *
 * @param page            the validated page definition (core defaults)
 * @param userWidgets     the persisted store board (`app.widgets`-shaped:
 *                        id + type + optional span override), or [] when the
 *                        user removed every tile.
 * @returns placements to render — the user board when it diverges from the
 *          defaults (any membership/order/span change), else the JSON defaults.
 */
export function effectiveBoard(
  page: PageDefinition,
  userWidgets: Array<{ id: string; type: string; span?: string }>,
): WidgetPlacement[] {
  const defaults = defaultBoard(page)
  if (userWidgets.length === 0) return [] // honest empty state — the page shows its S2 CTA
  const identical =
    userWidgets.length === defaults.length &&
    userWidgets.every((w, i) => w.id === defaults[i]?.id && w.type === defaults[i]?.type && !w.span)
  if (identical) return defaults
  return userWidgets.map((w) => ({ id: w.id, type: w.type, span: w.span as WidgetPlacement['span'] | undefined }))
}
