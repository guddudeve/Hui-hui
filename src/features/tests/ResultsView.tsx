// ============================================================================
// ResultsView — S-results: score ring + six stat cards + actions.
// Presentational child of /tests. Reads the live history baseline straight
// from the store mirror (app.history) for the "vs your past avg" stat —
// legacy detects whether this attempt has already landed as history[0] by
// matching name/score/total before slicing the baseline; keep that exactly
// or the stat silently reads ≈ 0.
// Upgrade: the score counts up (ease-out, ~900 ms) on entry; skipped when
// the user has reduce-motion on (Settings → appearance).
// ============================================================================
import { createEffect, createMemo, createSignal } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { BarChart3, Check, CircleDot, RotateCcw, Target, Timer, TrendingUp, Trophy, X } from '@/components/icons'
import { GlassCard, ProgressRing } from '@/components/ui'
import { app } from '@/state/store.solid'
import { cn } from '@/lib/utils'
import type { ResultData } from '@/features/tests/types'

// PORT-NOTE: the `resultStat` {#snippet} maps to a local component (Solid has
// no snippets); call sites and classes are unchanged.
function ResultStat(props: { Icon: typeof Check; label: string; value: string; tone: string }): JSX.Element {
        return (
                <GlassCard class="p-4 flex flex-col gap-1">
                        <span class={cn('flex items-center gap-1.5 text-xs', props.tone)}><props.Icon class="size-4" /> {props.label}</span>
                        <span class="text-2xl font-light tabular">{props.value}</span>
                </GlassCard>
        )
}

interface ResultsViewProps {
        result: ResultData
        onAnalysis: () => void
        onBack: () => void
}

export default function ResultsView(props: ResultsViewProps): JSX.Element {
        const pct = createMemo(() => (props.result.score / props.result.total) * 100)
        const accuracy = createMemo(
                () => (props.result.correct + props.result.wrong > 0 ? (props.result.correct / (props.result.correct + props.result.wrong)) * 100 : 0)
        )
        // You vs. you: compare this attempt against the average of your PREVIOUS
        // attempts (see header note — the landed-detection must match legacy).
        const prevAvg = createMemo(() => {
                const history = app.history
                const landed =
                        history[0] && history[0].name === props.result.test.name && history[0].score === props.result.score && history[0].total === props.result.total
                const rows = landed ? history.slice(1) : history
                if (!rows.length) return null
                return rows.reduce((a, h) => a + (h.total ? (h.score / h.total) * 100 : 0), 0) / rows.length
        })

        // Count-up (upgrade) — 0 → score with a cubic ease-out. Re-runs per mount
        // (the view remounts for every attempt) and honors app.reduceMotion.
        const [shownScore, setShownScore] = createSignal(0)
        createEffect(
                () => ({ reduce: app.reduceMotion, target: props.result.score }),
                (v) => {
                        if (v.reduce) {
                                setShownScore(v.target)
                                return
                        }
                        const dur = 900
                        const start = performance.now()
                        let raf = 0
                        const step = (t: number) => {
                                const p = Math.min(1, (t - start) / dur)
                                setShownScore(Math.round(v.target * (1 - Math.pow(1 - p, 3))))
                                if (p < 1) raf = requestAnimationFrame(step)
                        }
                        raf = requestAnimationFrame(step)
                        return () => cancelAnimationFrame(raf)
                },
        )

        return (
                <div class="h-full overflow-y-auto scroll-area">
                        <div class="max-w-4xl mx-auto flex flex-col gap-4 py-2">
                                <div class="text-center py-4">
                                        <span class="inline-grid place-items-center size-16 rounded-2xl bg-primary/15 text-primary mb-3">
                                                <Trophy class="size-8" />
                                        </span>
                                        <p class="text-sm text-muted-foreground mt-1">{props.result.test.name}</p>
                                </div>

                                <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <GlassCard class="p-6 flex flex-col items-center justify-center md:col-span-1">
                                                <ProgressRing value={pct() / 100} size={140} stroke={10} valueClass="text-primary">
                                                        <div class="text-center">
                                                                <div class="text-3xl font-light tabular">{shownScore()}</div>
                                                                <div class="text-xs text-muted-foreground">/ {props.result.total}</div>
                                                        </div>
                                                </ProgressRing>
                                                <p class="mt-3 text-sm text-muted-foreground">Final Score</p>
                                        </GlassCard>

                                        <div class="md:col-span-2 grid grid-cols-2 gap-4">
                                                <ResultStat Icon={Check} label="Correct" value={String(props.result.correct)} tone="text-white" />
                                                <ResultStat Icon={X} label="Wrong" value={String(props.result.wrong)} tone="text-white/50" />
                                                <ResultStat Icon={CircleDot} label="Unattempted" value={String(props.result.unattempted)} tone="text-muted-foreground" />
                                                <ResultStat Icon={Target} label="Accuracy" value={`${accuracy().toFixed(0)}%`} tone="text-primary" />
                                                <ResultStat
                                                        Icon={TrendingUp}
                                                        label="vs your past avg"
                                                        value={(() => {
                                                                const pa = prevAvg()
                                                                return pa !== null ? `${pct() - pa >= 0 ? '+' : '−'}${Math.abs(pct() - pa).toFixed(1)}` : '—'
                                                        })()}
                                                        tone={(() => {
                                                                const pa = prevAvg()
                                                                return pa !== null && pct() >= pa ? 'text-primary' : 'text-white/80'
                                                        })()}
                                                />
                                                <ResultStat Icon={Timer} label="Time" value={`${props.result.timeTaken}m`} tone="text-foreground" />
                                        </div>
                                </div>

                                <div class="flex items-center justify-center gap-3 pt-2">
                                        <button onClick={() => props.onAnalysis()} class="flex items-center gap-2 rounded-full bg-cream text-cream-foreground px-5 py-2.5 text-sm font-medium hover:opacity-90">
                                                <BarChart3 class="size-4" /> Review &amp; Analysis
                                        </button>
                                        <button onClick={() => props.onBack()} class="flex items-center gap-2 rounded-full bg-white/5 border border-border px-5 py-2.5 text-sm hover:bg-white/10">
                                                <RotateCcw class="size-4" /> Back to Tests
                                        </button>
                                </div>
                        </div>
                </div>
        )
}
