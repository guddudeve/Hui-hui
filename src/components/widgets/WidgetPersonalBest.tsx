import { createMemo, For, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import type { HistorySlice } from '@/domain/self-stats'
import { personalBests } from '@/domain/self-stats'
import Header from './Header'
import { cn } from '@/lib/utils'
import { Trophy, ArrowUpRight } from '@/components/icons'

export default function WidgetPersonalBest(): JSX.Element {
        const pb = createMemo(() => personalBests(app.history as HistorySlice[], app.studyHeatmap))
        const recent = createMemo(() => app.history.slice(0, 5))
        const avg = createMemo(() =>
                app.history.length
                        ? app.history.reduce((a, h) => a + (h.total ? (h.score / h.total) * 100 : 0), 0) / app.history.length
                        : 0
        )
        const maxPct = createMemo(() => Math.max(1, ...recent().map((h) => (h.total ? (h.score / h.total) * 100 : 0))))
        const best = createMemo(() => pb().bestTest)

        return (
                <div class="flex flex-col h-full">
                        <Header title="Personal Best" onclick={() => app.setTab('analytics')} icon={<Trophy class="size-3.5" aria-hidden="true" />} />
                        <Show
                                when={best()}
                                fallback={<p class="text-xs text-muted-foreground mt-2">Attempt a test to set your first personal best.</p>}
                        >
                                {(b) => (
                                        <>
                                                <div class="flex items-baseline gap-2 mt-1">
                                                        <span class="text-[28px] font-light tracking-tight tabular leading-none">{Math.round(b().pct)}%</span>
                                                        <span class="text-xs text-primary flex items-center">
                                                                <ArrowUpRight class="size-3" aria-hidden="true" />
                                                                {`+${Math.max(0, Math.round(b().pct - avg()))} vs avg`}
                                                        </span>
                                                </div>
                                                <p class="text-[12px] text-muted-foreground truncate mt-0.5" title={b().name}>{b().name}</p>
                                                <p class="text-[12px] text-muted-foreground mt-0.5">
                                                        {b().daysAgo === 0 ? 'set today' : `set ${b().daysAgo}d ago`} · avg {Math.round(avg())}%
                                                </p>
                                        </>
                                )}
                        </Show>
                        <div class="mt-auto">
                                <p class="text-[12px] uppercase tracking-[0.1em] text-muted-foreground mb-1.5">Last {recent().length} attempts</p>
                                {/* Fixed-width chart columns (the old flex-1 bars stretched to ~116px
                                                pills on the wide 2-col tile and read as loading skeletons). Each
                                                attempt is a labeled mini column: % caption rides its bar. */}
                                <div class="flex items-end gap-2 h-12">
                                        <For each={recent()}>
                                                {(h) => {
                                                        const pct = () => (h.total ? (h.score / h.total) * 100 : 0)
                                                        const isBest = () => (best() ? pct() >= best()!.pct : false)
                                                        return (
                                                                <span class="flex h-full w-9 flex-col items-center justify-end gap-1 md:w-12" title={`${h.name} · ${Math.round(pct())}%`}>
                                                                        <span class={cn('text-[12px] leading-none tabular', isBest() ? 'text-foreground' : 'text-muted-foreground/70')}>
                                                                                {Math.round(pct())}%
                                                                        </span>
                                                                        <span
                                                                                class={cn('w-full rounded-t-[3px]', isBest() ? 'bg-white' : 'bg-white/25')}
                                                                                style={`height: ${Math.max(3, (pct() / maxPct()) * 28)}px`}
                                                                        ></span>
                                                                </span>
                                                        )
                                                }}
                                        </For>
                                </div>
                        </div>
                </div>
        )
}
