import { createMemo, createSignal, For, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import DeltaChip from './DeltaChip'
import { cn } from '@/lib/utils'
import { windowCells, smoothPath, pctDelta, dayShort, dayLong } from './shared'

export default function WidgetHeroChart(): JSX.Element {
        // HERO CHART — big period total, delta pill, smooth gradient area curve with
        // a hover probe (vertical hairline + dot + tooltip card, like the reference's
        // MRR chart), date axis and a cream "today" pill on the axis.
        const [days, setDays] = createSignal<7 | 30>(30)
        const DAY_OPTIONS: (7 | 30)[] = [7, 30]
        const [hover, setHover] = createSignal<number | null>(null)
        let wrapRef: HTMLDivElement | undefined

        const cells = createMemo(() => windowCells(app.studyHeatmap, days()))
        const n = createMemo(() => app.studyHeatmap.length)
        const curMins = createMemo(() => app.studyHeatmap.slice(Math.max(0, n() - days())).map((c) => Math.max(0, c.minutes)))
        const prevMins = createMemo(() =>
                app.studyHeatmap.slice(Math.max(0, n() - days() * 2), Math.max(0, n() - days())).map((c) => Math.max(0, c.minutes))
        )
        const total = createMemo(() => curMins().reduce((a, b) => a + b, 0))
        const prevTotal = createMemo(() => prevMins().reduce((a, b) => a + b, 0))
        const hours = createMemo(() => Math.round((total() / 60) * 10) / 10)
        const W = 900
        const H = 150
        const max = createMemo(() => Math.max(1, ...cells().map((c) => c.minutes)))
        const pts = createMemo(() =>
                cells().map((c, i) => ({
                        x: cells().length > 1 ? (i / (cells().length - 1)) * W : W / 2,
                        y: H - 8 - (c.minutes / max()) * (H - 28),
                }))
        )
        const line = createMemo(() => smoothPath(pts()))
        const area = createMemo(() => (line() ? `${line()} L ${W} ${H} L 0 ${H} Z` : ''))

        // Restrained value gridlines — a quarter/half/three-quarter ladder plus a
        // slightly stronger baseline, exactly the reference chart's quiet rails.
        const GRID = createMemo(() => [0.25, 0.5, 0.75].map((f) => H - 8 - f * (H - 28)))
        const BASE_Y = H - 8

        function onMove(e: PointerEvent) {
                const el = wrapRef
                if (!el || pts().length < 2) return
                const rect = el.getBoundingClientRect()
                const rel = (e.clientX - rect.left) / rect.width
                const idx = Math.max(0, Math.min(pts().length - 1, Math.round(rel * (pts().length - 1))))
                setHover(idx)
        }

        const hc = createMemo(() => {
                const h = hover()
                return h !== null ? cells()[h] ?? null : null
        })
        const hp = createMemo(() => {
                const h = hover()
                return h !== null ? pts()[h] ?? null : null
        })

        return (
                <Show
                        when={!app.studyHeatmap.length}
                        fallback={
                                <div class="flex flex-col h-full min-h-0">
                                        {/* flex-wrap lets the controls row drop under the number on narrow
                                                cards (phones) instead of squeezing the label into two lines */}
                                        <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                                                <div class="min-w-0">
                                                        <p class="text-[32px] font-light tracking-tight tabular leading-none">
                                                                {hours()}
                                                                <span class="text-lg text-muted-foreground ml-0.5">h</span>
                                                        </p>
                                                        <p class="text-[12px] text-muted-foreground mt-1.5">studied · last {days()} days</p>
                                                </div>
                                                <div class="flex items-center gap-2">
                                                        <DeltaChip pct={pctDelta(total(), prevTotal())} pill tail={`over last ${days()} days`} />
                                                        <div class="flex items-center gap-0.5 rounded-full bg-white/[0.05] ring-1 ring-white/[0.06] p-0.5">
                                                                <For each={DAY_OPTIONS}>
                                                                        {(p) => (
                                                                                <button
                                                                                        onClick={() => {
                                                                                                setDays(p)
                                                                                                setHover(null)
                                                                                        }}
                                                                                        aria-pressed={days() === p ? 'true' : 'false'}
                                                                                        class={cn(
                                                                                                'rounded-full px-2 py-0.5 text-[12px] font-medium transition-colors',
                                                                                                days() === p ? 'bg-white text-black' : 'text-muted-foreground hover:text-foreground'
                                                                                        )}
                                                                                >
                                                                                        {p}D
                                                                                </button>
                                                                        )}
                                                                </For>
                                                        </div>
                                                </div>
                                        </div>

                                        {/* chart + probe overlay */}
                                        <div
                                                ref={(el) => (wrapRef = el)}
                                                class="relative flex-1 min-h-0 mt-2"
                                                role="presentation"
                                                onPointerMove={onMove}
                                                onPointerLeave={() => setHover(null)}
                                        >
                                                <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" class="absolute inset-0 h-full w-full" aria-hidden="true">
                                                        <defs>
                                                                <linearGradient id="hero-area-fill" x1="0" y1="0" x2="0" y2="1">
                                                                        <stop offset="0%" stop-color="oklch(1 0 0 / 0.18)"></stop>
                                                                        <stop offset="55%" stop-color="oklch(1 0 0 / 0.05)"></stop>
                                                                        <stop offset="100%" stop-color="oklch(1 0 0 / 0)"></stop>
                                                                </linearGradient>
                                                        </defs>
                                                        <Show when={area()}>
                                                                <path d={area()} fill="url(#hero-area-fill)"></path>
                                                        </Show>
                                                        {/* quiet rails: quarter ladder + baseline under the fill */}
                                                        <For each={GRID()}>
                                                                {(gy) => (
                                                                        <line x1="0" y1={gy} x2={W} y2={gy} stroke="oklch(1 0 0 / 0.05)" stroke-width="1" vector-effect="non-scaling-stroke"></line>
                                                                )}
                                                        </For>
                                                        <line x1="0" y1={BASE_Y} x2={W} y2={BASE_Y} stroke="oklch(1 0 0 / 0.08)" stroke-width="1" vector-effect="non-scaling-stroke"></line>
                                                        <Show when={line()}>
                                                                <path d={line()} fill="none" stroke="oklch(1 0 0 / 0.7)" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linecap="round"></path>
                                                        </Show>
                                                </svg>
                                                {/* probe: hairline + dot + tooltip (percent-positioned — the svg is
                                                        non-uniformly scaled, percentages stay linear) */}
                                                <Show when={hc() && hp()} keyed>
                                                        {(p) => (
                                                                <>
                                                                        <span aria-hidden="true" class="absolute top-0 bottom-0 w-px bg-white/20" style={`left: ${(p.x / W) * 100}%`}></span>
                                                                        <span
                                                                                aria-hidden="true"
                                                                                class="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cream ring-4 ring-cream/15"
                                                                                style={`left: ${(p.x / W) * 100}%; top: ${(p.y / H) * 100}%`}
                                                                        ></span>
                                                                        {/* white pill tooltip — the reference's signature inverted probe,
                                                                                same cream language as the "today" axis pill */}
                                                                        <div
                                                                                class="absolute top-1 z-10 whitespace-nowrap rounded-full bg-cream py-1 pl-2.5 pr-3 text-[12px] font-medium text-cream-foreground elev-1"
                                                                                style={`left: clamp(64px, ${(p.x / W) * 100}%, calc(100% - 64px)); transform: translateX(-50%)`}
                                                                        >
                                                                                <span class="text-cream-foreground/60">{dayLong(hc()!.date)}</span>
                                                                                <span class="mx-1.5 text-cream-foreground/30" aria-hidden="true">·</span>
                                                                                <span class="tabular">{(hc()!.minutes / 60).toFixed(1)}h</span>
                                                                        </div>
                                                                </>
                                                        )}
                                                </Show>
                                        </div>

                                        {/* date axis + today pill (the reference's highlighted "May 10" — the
                                                pill REPLACES the last axis label, which would duplicate it) */}
                                        <div class="relative mt-1.5 flex items-center justify-between text-[12px] text-muted-foreground/90 tabular">
                                                <span>{dayShort(cells()[0]?.date ?? '')}</span>
                                                <span class="hidden sm:block">{dayShort(cells()[Math.floor((cells().length - 1) / 3)]?.date ?? '')}</span>
                                                <span class="hidden sm:block">{dayShort(cells()[Math.floor(((cells().length - 1) * 2) / 3)]?.date ?? '')}</span>
                                                <span aria-hidden="true" class="absolute right-0 -top-1 translate-y-0 rounded-full bg-primary px-2.5 py-0.5 text-[12px] font-semibold text-primary-foreground elev-1">
                                                        {dayShort(cells()[cells().length - 1]?.date ?? 'today')}
                                                </span>
                                        </div>
                                </div>
                        }
                >
                        <div class="flex flex-col h-full" aria-busy="true" aria-live="polite">
                                <div class="h-8 w-40 rounded bg-white/10 animate-pulse"></div>
                                <div class="flex-1 mt-3 rounded-xl bg-white/[0.03] animate-pulse"></div>
                        </div>
                </Show>
        )
}
