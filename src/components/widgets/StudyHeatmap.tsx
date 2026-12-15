import { createMemo, For, Repeat, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import type { HeatCell } from '@/data/content/content-types'
import { cn } from '@/lib/utils'

// Shared 15-week consistency grid — used on the dashboard and the analytics page.
// Rest days from the streak-week editor (Settings → streak chips) are dimmed in
// the grid and echoed in a M–S legend, so the weekly plan and the consistency
// data read as one system.
type StudyHeatmapProps = {
        class?: string
}

export default function StudyHeatmap(props: StudyHeatmapProps): JSX.Element {
        // Cold-boot guard: before the catalog hydrates, studyHeatmap is [] on a
        // fresh install / cleared storage — studyHeatmap[0].date below would crash
        // (caught in cold-profile QA, same class as the WidgetNextClass fix). The
        // grid becomes a quiet pulsing placeholder; the weekly-plan legend is user
        // state (persisted), not DB content, so it renders immediately.
        const weeks = createMemo(() => {
                const hm = app.studyHeatmap
                const out: HeatCell[][] = []
                if (hm.length) {
                        // pad the front so week columns align to Sunday-start weeks
                        const firstDow = new Date(hm[0]!.date + 'T00:00:00').getDay()
                        let cur: HeatCell[] = Array.from({ length: firstDow }, () => ({ date: '', minutes: -1 }))
                        hm.forEach((c) => {
                                cur.push(c)
                                if (cur.length === 7) {
                                        out.push(cur)
                                        cur = []
                                }
                        })
                        if (cur.length) out.push(cur)
                }
                return out
        })

        const level = (m: number) =>
                m <= 0 ? 'bg-white/[0.05]' : m < 60 ? 'bg-white/20' : m < 130 ? 'bg-white/40' : m < 220 ? 'bg-white/65' : 'bg-white/90'

        // Today gets a quiet white ring so the grid reads as "live progress" —
        // matches the streak widget's today-ring (same visual language).
        const now = new Date()
        const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
        const todayIdx = (now.getDay() + 6) % 7 // Mon-first index, matches streakWeek

        // JS day (0=Sun) → rest set from the Mon-first streakWeek plan.
        const restJsDays = createMemo(
                () => new Set(Array.from({ length: 7 }, (_, d) => d).filter((d) => !app.streakWeek[(d + 6) % 7]))
        )
        const isRestCell = (date: string) => restJsDays().has(new Date(date + 'T00:00:00').getDay())

        const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

        return (
                <div class={cn('flex flex-col gap-2.5', props.class)}>
                        <div
                                class="flex items-start gap-[3px]"
                                role="img"
                                aria-label={weeks().length ? 'Study consistency over the last 15 weeks' : 'Study consistency loading'}
                                aria-busy={!weeks().length ? 'true' : 'false'}
                        >
                                <Show
                                        when={!weeks().length}
                                        fallback={
                                                <For each={weeks()}>
                                                        {(w) => (
                                                                <div class="flex flex-col gap-[3px]">
                                                                        <For each={w}>
                                                                                {(c) => (
                                                                                        <Show
                                                                                                when={c.minutes < 0}
                                                                                                fallback={
                                                                                                        <span
                                                                                                                title={`${c.date}${c.date === todayKey ? ' · today' : ''}${isRestCell(c.date) && c.minutes === 0 ? ' · scheduled rest' : ''} · ${Math.floor(c.minutes / 60)}h ${c.minutes % 60}m`}
                                                                                                                class={cn(
                                                                                                                        'size-[13px] rounded-[3px] transition-transform hover:scale-125',
                                                                                                                        level(c.minutes),
                                                                                                                        isRestCell(c.date) && c.minutes === 0 && 'opacity-40',
                                                                                                                        c.date === todayKey && 'ring-1 ring-white/70 ring-offset-1 ring-offset-background'
                                                                                                                )}
                                                                                                        ></span>
                                                                                                }
                                                                                        >
                                                                                                <span class="size-[13px] rounded-[3px] bg-transparent"></span>
                                                                                        </Show>
                                                                                )}
                                                                        </For>
                                                                </div>
                                                        )}
                                                </For>
                                        }
                                >
                                        <Repeat count={15}>
                                                {() => (
                                                        <div class="flex flex-col gap-[3px]">
                                                                <Repeat count={7}>
                                                                        {() => (
                                                                                <span class="size-[13px] rounded-[3px] bg-white/5 animate-pulse"></span>
                                                                        )}
                                                                </Repeat>
                                                        </div>
                                                )}
                                        </Repeat>
                                </Show>
                        </div>
                        {/* Weekly plan legend — filled dot = planned study day, hollow = rest.
                                Today is called out by the letter color ONLY: the grid cell above
                                already carries the today ring, and ringing this dot too made the
                                two outlines kiss across the 6px gap (dashboard fitting pass). */}
                        <div class="flex items-center gap-2 pt-0.5" aria-label="Weekly study plan">
                                <For each={DAY_LETTERS}>
                                        {(d, i) => (
                                                <span class="flex items-center gap-1">
                                                        <span class={cn('size-[7px] rounded-full', app.streakWeek[i()] ? 'bg-white/85' : 'bg-white/25')}></span>
                                                        <span class={cn('text-[12px]', i() === todayIdx ? 'text-foreground font-medium' : 'text-muted-foreground')}>{d}</span>
                                                </span>
                                        )}
                                </For>
                                <span class="text-[12px] text-muted-foreground/70 ml-0.5">· weekly plan</span>
                        </div>
                </div>
        )
}
