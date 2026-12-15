import { createMemo, createSignal, For, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import type { HistorySlice, Period } from '@/domain/self-stats'
import { periodDelta } from '@/domain/self-stats'
import DeltaChip from './DeltaChip'
import { cn } from '@/lib/utils'
import { pctDelta } from './shared'
import { Clock, CalendarCheck, Target, ClipboardCheck } from '@/components/icons'

export default function WidgetKpiRow(): JSX.Element {
        // KPI BAND — the reference's top metrics row: four hairline-separated cells,
        // each a quiet label, a huge light number and a delta chip vs the prior
        // window. The 7D/30D toggle re-bases every number at once.
        const [period, setPeriod] = createSignal<Period>('month')
        const PERIODS: Period[] = ['week', 'month']

        const d = createMemo(() => periodDelta(app.history as HistorySlice[], period(), app.studyHeatmap))
        const hours = createMemo(() => Math.round((d().minutes / 60) * 10) / 10)
        const prevHours = createMemo(() => Math.round((d().prevMinutes / 60) * 10) / 10)
        const scoreDelta = createMemo(() => (d().prevAvgPct > 0 ? Math.round((d().avgPct - d().prevAvgPct) * 10) / 10 : null))

        const cells = createMemo(() => [
                { label: 'Study time', icon: Clock, value: `${hours()}h`, pct: pctDelta(hours(), prevHours()), unit: '%' as const, noPrior: false },
                { label: 'Active days', icon: CalendarCheck, value: `${d().activeDays}`, pct: pctDelta(d().activeDays, d().prevActiveDays), unit: '%' as const, noPrior: false },
                { label: 'Avg test score', icon: Target, value: `${Math.round(d().avgPct)}%`, pct: scoreDelta(), unit: ' pts' as const, noPrior: scoreDelta() === null },
                { label: 'Tests taken', icon: ClipboardCheck, value: `${d().tests}`, pct: pctDelta(d().tests, d().prevTests), unit: '%' as const, noPrior: false },
        ])

        return (
                // @container decides the cell arrangement by CARD width, not viewport:
                //                                      on the 1400px canvas card the four cells share one hairline-divided row,
                //                                      but in a grid-mode column (~300–560px) they wrap into a 2×2 block — the
                //                                      old viewport-based `lg:flex-nowrap` forced all four onto one row inside
                //                                      narrow grid cards and painted the last cells over the neighbour widget.
                <div class="@container flex h-full min-h-0 items-center gap-4">
                        <div class="flex-1 flex flex-wrap @min-[560px]:flex-nowrap items-center @min-[560px]:divide-x @min-[560px]:divide-white/[0.06] gap-y-3 min-w-0">
                                <For each={cells()}>
                                        {(c) => {
                                                const Icon = c.icon
                                                return (
                                                        <div class="flex-1 basis-[40%] @min-[560px]:basis-auto min-w-[124px] @min-[560px]:px-6 @min-[560px]:first:pl-0 @min-[560px]:last:pr-0">
                                                                <p class="flex items-center gap-1.5 text-[12px] text-muted-foreground truncate">
                                                                        <Icon class="size-3 shrink-0 text-muted-foreground/60" aria-hidden="true" />
                                                                        {c.label}
                                                                </p>
                                                                <p class="text-[24px] font-light tracking-tight tabular leading-tight mt-1">{c.value}</p>
                                                                <div class="mt-1">
                                                                        <Show
                                                                                when={c.noPrior}
                                                                                fallback={<DeltaChip pct={c.pct} unit={c.unit} tail={`vs ${d().prevLabel}`} />}
                                                                        >
                                                                                <span class="text-[12px] text-muted-foreground">no prior {d().prevLabel}</span>
                                                                        </Show>
                                                                </div>
                                                        </div>
                                                )
                                        }}
                                </For>
                        </div>
                        {/* period re-base — the reference's "Last 30 days" control, miniaturized */}
                        <div class="hidden @min-[560px]:flex shrink-0 items-center gap-0.5 rounded-full bg-white/[0.05] ring-1 ring-white/[0.06] p-0.5">
                                <For each={PERIODS}>
                                        {(p) => (
                                                <button
                                                        onClick={() => setPeriod(p)}
                                                        aria-pressed={period() === p ? 'true' : 'false'}
                                                        class={cn(
                                                                'rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors',
                                                                period() === p ? 'bg-white text-black' : 'text-muted-foreground hover:text-foreground'
                                                        )}
                                                >
                                                        {p === 'week' ? '7 days' : '30 days'}
                                                </button>
                                        )}
                                </For>
                        </div>
                </div>
        )
}
