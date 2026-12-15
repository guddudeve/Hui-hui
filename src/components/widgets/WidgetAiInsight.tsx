import { createMemo, createSignal, For, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { Key } from '@/lib/solid/key'
import type { HistorySlice } from '@/domain/self-stats'
import { periodDelta, subjectMomentum, personalBests } from '@/domain/self-stats'
import { cn } from '@/lib/utils'
import { pctDelta, dayShort, GOOD, BAD } from './shared'
import { Sparkles } from '@/components/icons'

export default function WidgetAiInsight(): JSX.Element {
        // AI INSIGHTS — heuristic, honest insights composed from the same stats the
        // rest of the app quotes. "Ask AI" cycles through what the engine knows.
        const [i, setI] = createSignal(0)

        const d = createMemo(() => periodDelta(app.history as HistorySlice[], 'month', app.studyHeatmap))
        const hours = createMemo(() => Math.round((d().minutes / 60) * 10) / 10)
        const prevHours = createMemo(() => Math.round((d().prevMinutes / 60) * 10) / 10)
        const pct = createMemo(() => pctDelta(d().minutes, d().prevMinutes))
        const momentum = createMemo(() =>
                subjectMomentum(app.history as HistorySlice[], app.subjects.map((s) => s.name)).sort((a, b) => b.delta - a.delta)
        )
        const best = createMemo(() => momentum()[0])
        const worst = createMemo(() => momentum()[momentum().length - 1])
        const pb = createMemo(() => personalBests(app.history as HistorySlice[], app.studyHeatmap))

        // The legacy file pushed three conditional JSX insights into an array and
        // indexed it; here each insight is an id and the template renders the
        // branch — same content, same order, same cycling math.
        type InsightId = 'time' | 'accuracy' | 'bestday'
        const insightIds = createMemo<InsightId[]>(() => [
                ...(pct() !== null && pct() !== 0 ? (['time'] as const) : []),
                ...(best() && best()!.delta !== 0 ? (['accuracy'] as const) : []),
                ...(pb().bestDay ? (['bestday'] as const) : []),
        ])

        const primary = createMemo(() => (insightIds().length ? insightIds()[i() % insightIds().length] : null))
        const secondary = createMemo(() => (insightIds().length ? insightIds()[(i() + 1) % insightIds().length] : null))

        return (
                <div class="flex flex-col h-full min-h-0">
                        <div class="flex items-center justify-between pb-2.5 border-b border-white/[0.05]">
                                <span class="flex items-center gap-2 text-[12px] uppercase tracking-[0.1em] font-medium text-muted-foreground">
                                        <span class="grid size-6 place-items-center rounded-lg bg-white/[0.06] ring-1 ring-white/[0.07]">
                                                <Sparkles class="size-3 text-white/75" aria-hidden="true" />
                                        </span>
                                        AI Insights
                                </span>
                                <button
                                        onClick={() => setI(i() + 1)}
                                        disabled={insightIds().length === 0}
                                        title={insightIds().length === 0 ? 'No data yet' : 'Next insight'}
                                        class="flex items-center gap-1.5 rounded-full bg-white/[0.05] ring-1 ring-white/[0.06] px-2.5 py-1 text-[12px] font-medium transition-colors hover:bg-white/10 disabled:opacity-40"
                                >
                                        <Sparkles class="size-3" aria-hidden="true" /> Ask AI
                                </button>
                        </div>
                        <div class="flex-1 min-h-0 flex flex-col justify-center gap-3.5 py-2">
                                <Show
                                        when={insightIds().length === 0}
                                        fallback={
                                                <>
                                                        {/* primary insight — <Key> replays the fadeUp on cycle (legacy keyed the <p>).
                                                                Trend phrases carry the quiet directional indicator (arrow glyph + the
                                                                muted delta tones DeltaChip already owns) so changes scan at a glance. */}
                                                        <Key value={primary()}>
                                                                {() => (
                                                                        <p class="text-[17px] font-light leading-relaxed text-foreground/90 text-balance" style="animation: fadeUp 0.3s ease">
                                                                                <Show
                                                                                        when={primary() === 'time'}
                                                                                        fallback={
                                                                                                <Show
                                                                                                        when={primary() === 'accuracy' && best()}
                                                                                                        fallback={
                                                                                                                <Show when={primary() === 'bestday' && pb().bestDay} keyed>
                                                                                                                        {(bd) => (
                                                                                                                                <>
                                                                                                                                        <span class="font-semibold text-white">{d().activeDays} active days</span>
                                                                                                                                        {' '}this month — best day{' '}
                                                                                                                                        <span class="font-semibold text-white">{bd.hours}h</span>
                                                                                                                                        {' '}on {dayShort(bd.date)}.
                                                                                                                                </>
                                                                                                                        )}
                                                                                                                </Show>
                                                                                                        }
                                                                                                >
                                                                                                        {(b) => (
                                                                                                                <>
                                                                                                                        <span class="font-semibold text-white">{b().subject}</span>
                                                                                                                        {' '}accuracy moved{' '}
                                                                                                                        <span class="font-semibold" style={`color: ${b().delta > 0 ? GOOD : BAD}`}>
                                                                                                                                {b().delta > 0 ? '↑' : '↓'} {Math.abs(Math.round(b().delta * 10) / 10)} pts
                                                                                                                        </span>
                                                                                                                        {' '}across your last three attempts
                                                                                                                        {worst() && worst() !== b() && worst()!.delta < 0 ? (
                                                                                                                                <>
                                                                                                                                        {' — keep an eye on '}
                                                                                                                                        <span class="font-semibold text-white">{worst()!.subject}</span>.
                                                                                                                                </>
                                                                                                                        ) : (
                                                                                                                                '.'
                                                                                                                        )}
                                                                                                                </>
                                                                                                        )}
                                                                                                </Show>
                                                                                        }
                                                                                >
                                                                                        <>
                                                                                                Study time is{' '}
                                                                                                <span class="font-semibold" style={`color: ${pct()! > 0 ? GOOD : BAD}`}>
                                                                                                        {pct()! > 0 ? '↑' : '↓'} {Math.abs(pct()!)}%
                                                                                                </span>
                                                                                                {' '}this month —{' '}
                                                                                                <span class="font-semibold text-white">{hours()}h</span>
                                                                                                {' '}vs {prevHours()}h the month before.
                                                                                        </>
                                                                                </Show>
                                                                        </p>
                                                                )}
                                                        </Key>
                                                        {/* secondary insight — fills the tall canvas card instead of one
                                                                sentence floating in dead space; cycles opposite the primary */}
                                                        <Show when={insightIds().length > 1 && secondary()} keyed>
                                                                {(s) => (
                                                                        <p class="text-[13px] leading-relaxed text-muted-foreground text-balance" style="animation: fadeUp 0.35s ease">
                                                                                <Show
                                                                                        when={s === 'time'}
                                                                                        fallback={
                                                                                                <Show
                                                                                                        when={s === 'accuracy' && best()}
                                                                                                        fallback={
                                                                                                                <Show when={s === 'bestday' && pb().bestDay} keyed>
                                                                                                                        {(bd) => (
                                                                                                                                <>
                                                                                                                                        <span class="font-semibold text-white">{d().activeDays} active days</span>
                                                                                                                                        {' '}this month — best day{' '}
                                                                                                                                        <span class="font-semibold text-white">{bd.hours}h</span>
                                                                                                                                        {' '}on {dayShort(bd.date)}.
                                                                                                                                </>
                                                                                                                        )}
                                                                                                                </Show>
                                                                                                        }
                                                                                                >
                                                                                                        {(b) => (
                                                                                                                <>
                                                                                                                        <span class="font-semibold text-white">{b().subject}</span>
                                                                                                                        {' '}accuracy moved{' '}
                                                                                                                        <span class="font-semibold" style={`color: ${b().delta > 0 ? GOOD : BAD}`}>
                                                                                                                                {b().delta > 0 ? '↑' : '↓'} {Math.abs(Math.round(b().delta * 10) / 10)} pts
                                                                                                                        </span>
                                                                                                                        {' '}across your last three attempts
                                                                                                                        {worst() && worst() !== b() && worst()!.delta < 0 ? (
                                                                                                                                <>
                                                                                                                                        {' — keep an eye on '}
                                                                                                                                        <span class="font-semibold text-white">{worst()!.subject}</span>.
                                                                                                                                </>
                                                                                                                        ) : (
                                                                                                                                '.'
                                                                                                                        )}
                                                                                                                </>
                                                                                                        )}
                                                                                                </Show>
                                                                                        }
                                                                                >
                                                                                        <>
                                                                                                Study time is{' '}
                                                                                                <span class="font-semibold" style={`color: ${pct()! > 0 ? GOOD : BAD}`}>
                                                                                                        {pct()! > 0 ? '↑' : '↓'} {Math.abs(pct()!)}%
                                                                                                </span>
                                                                                                {' '}this month —{' '}
                                                                                                <span class="font-semibold text-white">{hours()}h</span>
                                                                                                {' '}vs {prevHours()}h the month before.
                                                                                        </>
                                                                                </Show>
                                                                        </p>
                                                                )}
                                                        </Show>
                                                </>
                                        }
                                >
                                        <p class="text-[17px] font-light leading-relaxed text-foreground/90 text-balance" style="animation: fadeUp 0.3s ease">
                                                Log a focus session or take a test — personal insights appear as your own data builds.
                                        </p>
                                </Show>
                        </div>
                        <Show when={insightIds().length > 1}>
                                <div class="flex items-center gap-1.5 pt-0.5" role="group" aria-label={`Insight ${Math.floor(i() % insightIds().length) + 1} of ${insightIds().length}`}>
                                        <For each={insightIds()}>
                                                {(_, di) => (
                                                        <span class={cn('h-1 rounded-full transition-all duration-300', di() === i() % insightIds().length ? 'w-5 bg-white/80' : 'w-1.5 bg-white/20')}></span>
                                                )}
                                        </For>
                                        <span class="ml-auto text-[12px] text-muted-foreground/70 tabular">{insightIds().length} insights</span>
                                </div>
                        </Show>
                </div>
        )
}
