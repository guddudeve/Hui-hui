// ============================================================================
// PageRenderer — renders a validated PageDefinition (master-spec §7).
// ============================================================================
// The ONLY component that turns declarative page JSON into DOM. It owns:
//   - layout params → safe Tailwind classes (through closed literal maps —
//     definitions reference tokens, never raw classes, so JSON can never
//     inject CSS and the Tailwind scanner always sees every variant),
//   - per-tile chrome: GlassCard + span classes + mobile min-height floors
//     + the shared staggered entrance (45ms/tile, capped),
//   - the widget lifecycle states (spec §8):
//       ok       → the component renders (inside an error boundary)
//       disabled → owning package off → placeholder + enable affordance
//       missing  → unknown type → quiet placeholder (never crash, T4)
//   - an optional `customize` render-prop overlay per tile (the dashboard's
//     in-page edit mode renders its move/resize/remove controls through it).
//
// Deliberate v1 scope: one bento-style grid per page (the schema validates
// exactly this). Additional layout types (stack/split/flex) extend the
// schema + this component — pages and widgets stay untouched.
// ============================================================================
import { createMemo, Errored, For, Match, Switch } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { GlassCard } from '@/components/ui'
import WidgetContent from '@/components/widgets/WidgetContent'
import { Puzzle, RefreshCw } from '@/components/icons'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { mediaQuery } from '@/state/media.solid'
import { appStore } from '@/state/store'
import type { PageDefinition } from './page-engine'
import {
        manifestFor,
        mobileMinHFor,
        spanClassFor,
        widgetStatus,
        type WidgetPlacement,
} from '@/platform/widgets/widget-engine'

export interface PageRendererProps {
        /** The validated page definition (layout + regions metadata). */
        page: PageDefinition
        /** Effective placements (core defaults merged with user overrides). */
        widgets: WidgetPlacement[]
        /** Package-enabled check (injected — keeps this component service-free). */
        enabled: (packageId: string) => boolean
        /** Optional per-tile edit overlay (rendered above the widget content). */
        customize?: (placement: WidgetPlacement, index: number) => JSX.Element
        /** Collapses entrance animations when the user prefers reduced motion. */
        reduceMotion?: boolean
}

// --- Closed class maps (Tailwind-scannable literals) -------------------------
// Definitions may only reference columns/row-units present here; unknown
// values degrade (content-sized rows) with a console warn — never dead CSS.
const MOBILE_COLS: Record<number, string> = {
        1: 'grid-cols-1',
        2: 'grid-cols-2',
        3: 'grid-cols-3',
        4: 'grid-cols-4',
}
const LG_COLS: Record<number, string> = {
        1: 'lg:grid-cols-1',
        2: 'lg:grid-cols-2',
        3: 'lg:grid-cols-3',
        4: 'lg:grid-cols-4',
        5: 'lg:grid-cols-5',
        6: 'lg:grid-cols-6',
}
const ROW_UNITS: Record<number, string> = {
        80: 'sm:auto-rows-[80px]',
        96: 'sm:auto-rows-[96px]',
        104: 'sm:auto-rows-[104px]',
        112: 'sm:auto-rows-[112px]',
        120: 'sm:auto-rows-[120px]',
        128: 'sm:auto-rows-[128px]',
}

export function PageRenderer(props: PageRendererProps): JSX.Element {
        const gridClass = createMemo(() => {
                const { columns, mobileColumns, gap, rowUnitPx, dense } = props.page.layout
                const mobile = MOBILE_COLS[mobileColumns] ?? 'grid-cols-1'
                const lg = LG_COLS[columns] ?? 'lg:grid-cols-4'
                const rows = ROW_UNITS[rowUnitPx]
                if (!rows) console.warn(`[delta:page-renderer] unmapped row unit ${rowUnitPx}px — content-sized rows`)
                return cn('grid w-full', dense && 'grid-flow-row-dense', mobile, 'sm:grid-cols-2', lg, rows, gap)
        })

        // --- Tile chrome ---------------------------------------------------------------
        // `narrow` gates the mobile min-height floors: at sm+ the fixed row unit
        // owns tile height and an inline min-height would fight the row spans.
        const narrow = mediaQuery('(max-width: 639px)')
        const tileDelay = (i: number) => Math.min(i * 45, 540)

        function tileStyle(placement: WidgetPlacement, i: number): string {
                const min = narrow.current ? `min-height: ${mobileMinHFor(placement.type)}px; ` : ''
                if (props.reduceMotion) return `${min}animation: none`
                return `${min}animation: fadeUp 0.5s cubic-bezier(0.22, 1, 0.36, 1) backwards; animation-delay: ${tileDelay(i)}ms`
        }

        function enablePackage(packageId: string): void {
                appStore.getState().jumpToSettings()
                toast('Package disabled', { description: `Enable ${packageId} in Settings → Packages.` })
        }

        /** Narrow an unknown boundary error into the tile's user-facing message. */
        function errorMessage(error: unknown): string {
                return error instanceof Error ? error.message : 'The widget failed to render.'
        }

        return (
                <div class={gridClass()}>
                        <For each={props.widgets}>
                                {(placement, i) => {
                                        const status = createMemo(() => widgetStatus(placement.type, props.enabled))
                                        const manifest = createMemo(() => manifestFor(placement.type))
                                        return (
                                                <GlassCard
                                                        class={cn('group relative overflow-hidden p-5 card-hover', spanClassFor(placement))}
                                                        style={tileStyle(placement, i())}
                                                >
                                                        {/* overflow-hidden mirrors the glass-card contract: a widget that
                                                             outgrows its tile clips INSIDE its own card, never the grid. */}
                                                        {props.customize?.(placement, i())}
                                                        <Switch
                                                                fallback={
                                                                        /* Unknown widget type (missing package / typo): honest, quiet. */
                                                                        <div class="flex h-full items-center gap-2.5 text-muted-foreground">
                                                                                <span class="grid place-items-center size-8 rounded-lg border border-dashed border-white/15">
                                                                                        <Puzzle class="size-3.5" aria-hidden="true" />
                                                                                </span>
                                                                                <p class="text-[12px] leading-relaxed">
                                                                                        Unknown widget <span class="font-mono text-foreground/70">{placement.type}</span> — its
                                                                                        package is not installed.
                                                                                </p>
                                                                        </div>
                                                                }
                                                        >
                                                                <Match when={status() === 'ok'}>
                                                                        <div class="h-full">
                                                                                {/* Error isolation (spec §19): one widget throwing renders a
                                                                                     retry tile instead of unmounting the whole board. */}
                                                                                <Errored
                                                                                        fallback={(error, reset) => (
                                                                                                <div
                                                                                                        class="flex h-full flex-col items-start justify-center gap-2 text-left"
                                                                                                        role="alert"
                                                                                                >
                                                                                                        <p class="text-[13px] font-medium">
                                                                                                                {manifest()?.name ?? placement.type} hit a snag
                                                                                                        </p>
                                                                                                        <p class="text-[12px] leading-relaxed text-muted-foreground">
                                                                                                                {errorMessage(error())}
                                                                                                        </p>
                                                                                                        <button
                                                                                                                type="button"
                                                                                                                onClick={reset}
                                                                                                                class="mt-1 flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1.5 text-[12px] font-medium ring-1 ring-white/10 transition-colors hover:bg-white/10"
                                                                                                        >
                                                                                                                <RefreshCw class="size-3" aria-hidden="true" /> Try again
                                                                                                        </button>
                                                                                                </div>
                                                                                        )}
                                                                                >
                                                                                        <WidgetContent type={placement.type} />
                                                                                </Errored>
                                                                        </div>
                                                                </Match>
                                                                <Match when={status() === 'disabled' && manifest()}>
                                                                        {(m) => (
                                                                                /* Owning package disabled (Settings → Packages): quiet, labeled,
                                                                                     one click away from re-enabling. */
                                                                                <div class="flex h-full flex-col items-start justify-center gap-2.5">
                                                                                        <span class="grid place-items-center size-9 rounded-xl bg-white/[0.05] text-muted-foreground ring-1 ring-white/[0.07]">
                                                                                                <Puzzle class="size-4" aria-hidden="true" />
                                                                                        </span>
                                                                                        <div>
                                                                                                <p class="text-[13px] font-medium">{m().name}</p>
                                                                                                <p class="mt-0.5 text-[12px] text-muted-foreground">
                                                                                                        The <span class="text-foreground/80">{m().package}</span> package is disabled.
                                                                                                </p>
                                                                                        </div>
                                                                                        <button
                                                                                                type="button"
                                                                                                onClick={() => enablePackage(m().package)}
                                                                                                class="mt-1 rounded-full bg-white/[0.07] px-3 py-1.5 text-[12px] font-medium ring-1 ring-white/10 transition-colors hover:bg-white/10"
                                                                                        >
                                                                                                Enable in Settings
                                                                                        </button>
                                                                                </div>
                                                                        )}
                                                                </Match>
                                                        </Switch>
                                                </GlassCard>
                                        )
                                }}
                        </For>
                </div>
        )
}
