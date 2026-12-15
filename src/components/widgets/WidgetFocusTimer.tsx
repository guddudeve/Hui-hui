import { createMemo, For, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { ProgressRing } from '@/components/ui'
import { cn } from '@/lib/utils'
import { Timer, Pause, Play, RotateCcw } from '@/components/icons'

export default function WidgetFocusTimer(): JSX.Element {

        const total = createMemo(() => app.focusLenMin * 60)
        const pct = createMemo(() => (total() > 0 ? 1 - app.focusLeft / total() : 0))
        const mm = createMemo(() => Math.floor(app.focusLeft / 60))
        const ss = createMemo(() => app.focusLeft % 60)
        const LEN = [15, 25, 45, 60]

        return (
                // @container + stack/row split: the ring column needs ≥~420px to sit beside
                //                                      the controls; in grid cards (or a squeezed canvas) it stacks on top so
                //                                      nothing overflows the card (was a 12px overflow at 360px phones).
                //                                      Threshold history: 560 (clipped the canvas card) → 520 — but on the
                //                                      bento board the lg 2-col tile offers only ~444px inner width, and a
                //                                      520px cut still stacked there, overflowing the fixed 2-row (200px
                //                                      inner) tile by ~23px and clipping the footnote (caught in the
                //                                      dashboard fitting pass). 420 engages the row layout inside the
                //                                      narrowest lg tile while the phone column (<~350px inner) stays a
                //                                      stack. NOTE: the variants live on a CHILD of the @container element —
                //                                      a container cannot match queries against itself, so the old
                //                                      root-carried @xl:flex-row silently never applied anywhere (always
                //                                      column).
                <div class="@container flex h-full min-w-0">
                        <div class="flex h-full w-full flex-col @min-[420px]:flex-row items-center gap-5">
                                <div class="relative shrink-0">
                                        <ProgressRing value={pct()} size={118} stroke={8}>
                                                <div class="text-center">
                                                        <span class="text-2xl font-light tabular tracking-tight">
                                                                {String(mm()).padStart(2, '0')}:{String(ss()).padStart(2, '0')}
                                                        </span>
                                                        <p class="text-[12px] uppercase tracking-[0.14em] text-muted-foreground mt-0.5">
                                                                {app.focusRunning ? 'focusing' : 'ready'}
                                                        </p>
                                                </div>
                                        </ProgressRing>
                                        <Show when={app.focusRunning}>
                                                <span class="absolute top-2 right-2 size-2.5 rounded-full bg-primary live-dot"></span>
                                        </Show>
                                </div>

                                <div class="flex-1 min-w-0 flex flex-col @min-[420px]:h-full @min-[420px]:py-1 py-1 w-full">
                                        <div class="flex items-center gap-x-1.5 gap-y-0.5 flex-wrap text-muted-foreground">
                                                <span class="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.1em] font-medium">
                                                        <Timer class="size-3.5" aria-hidden="true" /> Focus Session
                                                </span>
                                                <span class="ml-auto text-[12px] text-muted-foreground tabular">
                                                        {app.focusSessionsToday} done today
                                                </span>
                                        </div>

                                        <div class="flex items-center gap-2 mt-3 flex-wrap">
                                                <button
                                                        onClick={() => (app.focusRunning ? app.pauseFocus() : app.startFocus())}
                                                        class="flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity"
                                                >
                                                        <Show when={app.focusRunning} fallback={<Play class="size-3.5 fill-current" aria-hidden="true" />}>
                                                                <Pause class="size-3.5 fill-current" aria-hidden="true" />
                                                        </Show>
                                                        {app.focusRunning ? 'Pause' : app.focusLeft < total() ? 'Resume' : 'Start'}
                                                </button>
                                                <button
                                                        onClick={() => app.resetFocus()}
                                                        class="grid place-items-center size-8 rounded-full bg-white/[0.07] text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors"
                                                        aria-label="Reset timer"
                                                >
                                                        <RotateCcw class="size-3.5" aria-hidden="true" />
                                                </button>
                                                <div class="flex items-center gap-1 flex-wrap justify-start @min-[420px]:ml-auto @min-[420px]:justify-end">
                                                        <For each={LEN}>
                                                                {(m) => (
                                                                        <button
                                                                                onClick={() => app.setFocusLen(m)}
                                                                                class={cn(
                                                                                        'rounded-full px-2.5 py-1 text-[12px] font-medium transition-all',
                                                                                        app.focusLenMin === m
                                                                                                ? 'bg-white text-black'
                                                                                                : 'bg-white/[0.07] text-muted-foreground hover:text-foreground'
                                                                                )}
                                                                        >
                                                                                {m}m
                                                                        </button>
                                                                )}
                                                        </For>
                                                </div>
                                        </div>
                                        <p class="text-[12px] text-muted-foreground mt-auto">
                                                Completed sessions add to today's study hours automatically.
                                        </p>
                                </div>
                        </div>
                </div>
        )
}
