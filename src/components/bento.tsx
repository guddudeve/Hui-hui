// ============================================================================
// BENTO GRID (Task 38) — module section + component, ported 1:1.
// ============================================================================
// Task 38 — BENTO GRID. The dashboard (and the Playground editor) render
// every widget as a tile in one structured mosaic: 4 columns on desktop,
// 2 on tablets, 1 on phones, on a fixed 112px row unit so tiles form crisp
// horizontal bands. Each widget type declares its col/row spans — hero
// surfaces earn big tiles, telemetry packs into the dense tail — which is
// what gives the layout the bento silhouette.
//
// PLATFORM MIGRATION: the span/min-height tables now DERIVE from the
// validated widget manifest catalog (definitions/widgets.json →
// platform/widgets/widget-engine) — the declarative source of truth. The
// exported names (BENTO_SPANS, MOBILE_MINH) are kept as the stable API the
// Playground imports; they are projections, not a second copy.
//
// Because geometry is owned by CSS grid, tiles can NEVER paint over each
// other: the entire class of desktop overlap bugs from the old absolute
// canvas is structurally impossible. grid-flow-row-dense backfills any
// hole left by a removed widget so edited layouts stay seamless.
import { SPAN_CLASSES, type SpanToken } from '@/platform/widgets/spans'
import { WIDGET_MANIFESTS } from '@/platform/widgets/widget-engine'

// Type → responsive span classes (manifest default per type). Unmapped
// types fall back to the standard 2×2 tile.
export const BENTO_SPANS: Record<string, string> = Object.fromEntries(
        Object.values(WIDGET_MANIFESTS).map((m) => [m.type, SPAN_CLASSES[m.span as SpanToken]]),
)

// Below sm there are no fixed row units — cards size to their content, with
// a per-type floor (from the manifests) so flex-column widgets never
// collapse on phones.
export const MOBILE_MINH: Record<string, number> = Object.fromEntries(
        Object.values(WIDGET_MANIFESTS).map((m) => [m.type, m.mobileMinH]),
)

// --- Component -----------------------------------------------------------------
import { For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import type { WidgetState } from '@/state/store'
import WidgetContent from './widgets/WidgetContent'
import { GlassCard } from './ui/index'
import { mediaQuery } from '@/state/media.solid'
import { cn } from '@/lib/utils'
import { spanClassFor, mobileMinHFor } from '@/platform/widgets/widget-engine'

// PORT-NOTE: the Svelte `overlay` prop was a Snippet<[WidgetState]> (per-tile
// chrome, e.g. the Playground's remove button); the Solid equivalent is a
// render-prop receiving the widget, rendered inside the card above the
// widget content.
type BentoProps = {
        widgets: WidgetState[]
        overlay?: (w: WidgetState) => JSX.Element
}

export default function Bento(props: BentoProps): JSX.Element {
        // `narrow` gates the mobile min-heights: at sm+ the fixed 112px row unit
        // owns tile height, and an inline min-height would fight the row spans.
        const narrow = mediaQuery('(max-width: 639px)')

        return (
                <div class="grid w-full grid-flow-row-dense grid-cols-1 gap-4 sm:auto-rows-[112px] sm:grid-cols-2 lg:grid-cols-4">
                        <For each={props.widgets}>
                                {(w) => (
                                        <GlassCard
                                                class={cn('group relative overflow-hidden p-5', spanClassFor(w))}
                                                style={narrow.current ? `min-height: ${mobileMinHFor(w.type)}px` : undefined}
                                        >
                                                {/* overflow-hidden mirrors the glass-card contract: if a widget's
                                                                content ever outgrows its tile it clips INSIDE its own card.
                                                                spanClassFor honors per-instance span overrides (Customize
                                                                mode) with the manifest default as fallback. */}
                                                {props.overlay?.(w)}
                                                <div class="h-full"><WidgetContent type={w.type} /></div>
                                        </GlassCard>
                                )}
                        </For>
                </div>
        )
}
