// ============================================================================
// /analytics — the read-only "mirror" (rebuild #7 per the user's order).
// Ported faithfully from src/lib/_legacy/pages/analytics.svelte (429 lines).
// Spec: src/lib/pages/analytics/CONTRACT.md + UI-BRIEF.md.
// ============================================================================
// KEPT FROM LEGACY (must-not-lose): lifetime KPI row (white/white-80 tones),
// the week|month period toggle feeding periodDelta, the shared StudyHeatmap
// (single source for home + analytics) + Less→More legend, the four-chart
// language (AreaChart / LineChart / BarChart / RadialBarChart — reused, not
// rebuilt), subject mastery bars, subject momentum with the ±0.05pp
// dead-zone, the You-vs-You comparison list (delta pp vs own previous avg,
// PB flags), the personal-bests board (two different "hours" numbers on
// purpose — V1 is watched-video hours, V11 is heatmap hours), and the
// AchievementsSection close. No leaderboard anywhere (Task 15).
//
// REBUILD DECISIONS (from the brief, not invented):
// - Loading gate (S1) follows the /library pattern: skeleton only while
//   !contentHydrated AND every backing array is still empty — an offline
//   cache (S2) renders the full page from the persisted arrays.
// - Delta chips stay MONOCHROME (legacy parity): widget-content/shared.ts
//   GOOD/BAD are green/red oklch — they would break the strict black &
//   white design. Up/Down still differ by GLYPH, not color alone.
// - Honesty rule (brief §3): null/empty ⇒ "no data yet", 0 ⇒ a real zero.
//   · delta row shows "no data yet" when history AND heatmap are both empty
//   · avg-score card renders '—' when the window has no tests (d.tests
//     disambiguates the avgPct===0 trap), V1 avg card '—' when history is []
//   · V8 guards the "Your last 0 weeks" title trap (empty heatmap → empty state)
// - The page scrolls in the layout's <main> (legacy inner scroller gone per
//   brief §3; the only internal scroll is V10's max-h-72 list).
// - Charts keep their container contracts: explicit h-56/h-52 wrappers,
//   never zero-height flex children (they measure the wrapper and render
//   nothing until both dimensions > 0).
//
// UPGRADES (beyond the faithful port, all monochrome):
// - U1 KPI count-up on first paint (easeOutCubic ~700ms). Skipped entirely
//   when app.reduceMotion or prefers-reduced-motion — JS animations are NOT
//   covered by the .motion-reduced CSS kill-switch, so gated explicitly.
// - U2 "Export report (CSV)" on the You-vs-You header, mirroring the
//   syllabus exportCsv pattern (quoting, blob download, toast) — dumps the
//   period deltas, weekly totals, every-test comparisons + personal bests.
//   (Coordinator upgrade mandate; overrides the brief's export non-goal.)
// - U3 Staggered fadeUp entrances per section (inline animation-delay —
//   Tailwind can't statically extract runtime-built classes; collapsed
//   app-wide by the motion-reduced toggle).
// - U4 a11y pass: sr-only data summaries for the four pointer-only charts,
//   V10 as a real <ul>/<li> list with spoken row labels, aria-pressed +
//   role="group" on the period toggle, aria-labels on KPI/delta cards.
// ============================================================================
import { For, Show, createEffect, createMemo, createSignal } from 'solid-js'
import type { Component } from 'solid-js'
import type { JSX } from '@solidjs/web'
import {
        Clock, TrendingUp, Flame, Target, Award, Activity, BookOpen, CalendarDays,
        ArrowUpRight, ArrowDownRight, UserRound, Trophy, CalendarCheck, ClipboardCheck,
        Download,
} from '@/components/icons'
import type { LucideIconProps } from '@/components/icons'
import { toast } from '@/lib/toast'
import { GlassCard, Pill } from '@/components/ui'
import { app, useSubjectProgress, useTotalHours } from '@/state/store.solid'
import { StudyHeatmap } from '@/components/widgets'
import AchievementsSection from '@/components/achievements-section'
import { AreaChart, LineChart, BarChart, RadialBarChart } from '@/components/charts'
import {
        periodDelta, weeklyTotals, testComparisons, subjectMomentum, personalBests, dayLabel,
        type Period, type HistorySlice,
} from '@/domain/self-stats'
import { cn } from '@/lib/utils'

// PORT-NOTE: the original typed icon slots with `IconComponent` from
// '@/lib/icon-type'. Under strictFunctionTypes the vendored lucide components
// (props: LucideIconProps) do not assign to that wider Component<IconProps>
// (its aria-hidden accepts boolean), so this alias keeps the registry's own
// component type until the shared type is reconciled.
type IconComponent = Component<LucideIconProps>

const PERIODS: { id: Period; label: string }[] = [
        { id: 'week', label: 'This week' },
        { id: 'month', label: 'This month' },
]

// Shared focus-visible language for keyboard users (library U4 pattern).
const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40'

// Staggered entrance (upgrade U3) — the profile/library rhythm.
const ANIM = 'animate-[fadeUp_0.45s_ease_both]'

// PORT-NOTE: the three top-level {#snippet} blocks (kpiCard / deltaCard /
// pbTile) map to local components — Solid has no snippets; call sites and
// classes are unchanged.
function KpiCard(props: { icon: IconComponent; label: string; value: number | string; suffix: string; tone: string; aria: string }): JSX.Element {
        const Ic = props.icon
        return (
                <GlassCard class={cn('p-4', ANIM)} aria-label={props.aria}>
                        <span class={cn('flex items-center gap-1.5 text-xs', props.tone)}><Ic class="size-4" aria-hidden="true" /> {props.label}</span>
                        <div class="mt-2 flex items-end gap-1">
                                <span class="text-3xl font-light tabular leading-none">{props.value}</span>
                                <Show when={props.value !== '—'}><span class="text-sm text-muted-foreground mb-0.5">{props.suffix}</span></Show>
                        </div>
                </GlassCard>
        )
}

function DeltaCard(props: {
        icon: IconComponent
        label: string
        value: string
        prev: string
        delta: number
        format: (v: number) => string
        deltaNeutral: boolean
        aria: string
        empty?: boolean
}): JSX.Element {
        const Ic = props.icon
        const up = createMemo(() => props.delta > 0)
        const flat = createMemo(() => props.deltaNeutral || props.delta === 0)
        return (
                <GlassCard class="p-4" aria-label={props.aria}>
                        <span class="flex items-center gap-1.5 text-xs text-muted-foreground"><Ic class="size-4" aria-hidden="true" /> {props.label}</span>
                        <Show
                                when={!props.empty}
                                fallback={
                                        <>
                                                <p class="mt-2 text-3xl font-light leading-none text-muted-foreground">—</p>
                                                <p class="text-[12px] text-muted-foreground mt-1.5">no data yet</p>
                                        </>
                                }
                        >
                                <div class="mt-2 flex items-end justify-between gap-2 flex-wrap">
                                        <span class="text-3xl font-light tabular leading-none">{props.value}</span>
                                        <span
                                                class={cn(
                                                        'flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[12px] font-medium tabular border',
                                                        flat()
                                                                ? 'bg-white/[0.04] border-border text-muted-foreground'
                                                                : up()
                                                                        ? 'bg-primary/15 border-primary/30 text-primary'
                                                                        : 'bg-white/[0.04] border-border text-white/50'
                                                )}
                                        >
                                                <Show when={!flat()}>
                                                        <Show when={up()} fallback={<ArrowDownRight class="size-3" aria-hidden="true" />}>
                                                                <ArrowUpRight class="size-3" aria-hidden="true" />
                                                        </Show>
                                                </Show>
                                                {flat() ? '±0' : props.format(props.delta)}
                                        </span>
                                </div>
                                <p class="text-[12px] text-muted-foreground mt-1.5 truncate" title={props.prev}>{props.prev}</p>
                        </Show>
                </GlassCard>
        )
}

function PbTile(props: { title: string; value: string; sub: string }): JSX.Element {
        return (
                <div class="rounded-xl bg-white/[0.03] border border-border p-3">
                        <p class="text-[12px] uppercase tracking-widest text-muted-foreground">{props.title}</p>
                        <p class="text-xl font-light tabular mt-1 leading-none">{props.value}</p>
                        <p class="text-[12px] text-muted-foreground mt-1 truncate" title={props.sub}>{props.sub}</p>
                </div>
        )
}

export default function AnalyticsPage(props?: { embedded?: boolean }): JSX.Element {
        // --- data (inline app.* reads only — destructuring loses reactivity) ---
        const subjectProgress = createMemo(() => useSubjectProgress())
        const totalHours = createMemo(() => useTotalHours())
        const history = createMemo(() => app.history)
        const studyHours = createMemo(() => app.studyHours)
        const SUBJECTS = createMemo(() => app.subjects)
        const studyHeatmap = createMemo(() => app.studyHeatmap)

        const [period, setPeriod] = createSignal<Period>('week')

        // S1 vs S2 gate: skeleton ONLY while nothing is hydrated and nothing is
        // cached (all backing arrays empty). An offline persisted profile renders.
        const loading = createMemo(
                () =>
                        !app.contentHydrated &&
                        studyHeatmap().length === 0 &&
                        history().length === 0 &&
                        studyHours().length === 0 &&
                        SUBJECTS().length === 0
        )

        // "You vs. You" honesty gate (brief V2): with no history AND no heatmap the
        // delta row would fabricate confident zeros (0h / ±0) — show "no data yet".
        const noSelfData = createMemo(() => history().length === 0 && studyHeatmap().length === 0)

        const avgScore = createMemo(
                () =>
                        history().length
                                ? Math.round(history().reduce((a, h) => a + (h.score / h.total) * 100, 0) / history().length)
                                : 0
        )

        // V5/V7 feed from live video completion (useSubjectProgress) — NOT from
        // app.subjectCompletion (legacy truth; that DB series is ignored here).
        const subjectBars = createMemo(() =>
                SUBJECTS().slice(0, 5).map((s) => ({
                        subject: s.name.slice(0, 4),
                        value: Math.round((subjectProgress()[s.id] ?? 0) * 100),
                        fill: s.color,
                }))
        )

        // V6 builds from history (12 newest attempts, reversed to chronological) —
        // NOT from app.scoreTrend (whose values are raw marks/300, legacy truth).
        const accuracyData = createMemo(() =>
                history().slice(0, 12).reverse().map((h, i) => ({ t: `T${i + 1}`, score: Math.round((h.score / h.total) * 100) }))
        )

        // --- You vs. You (self-stats engine — zero other-learner inputs) ---
        const d = createMemo(() => periodDelta(history() as HistorySlice[], period(), studyHeatmap()))
        const weeks = createMemo(() => weeklyTotals(8, studyHeatmap()))
        const comparisons = createMemo(() => testComparisons(history() as HistorySlice[]))
        const momentum = createMemo(() =>
                subjectMomentum(history() as HistorySlice[], SUBJECTS().slice(0, 6).map((s) => s.name))
        )
        const pb = createMemo(() => personalBests(history() as HistorySlice[], studyHeatmap()))
        const weekAvg = createMemo(() => (weeks().length ? weeks().reduce((a, w) => a + w.hours, 0) / weeks().length : 0))

        // sr-only chart summaries (U4) — the chart kit's tooltips are pointer-only
        // and its SVG labels are generic, so the page speaks the numbers itself.
        const hoursAvg = createMemo(
                () =>
                        studyHours().length
                                ? Math.round((studyHours().reduce((a, s) => a + s.hours, 0) / studyHours().length) * 10) / 10
                                : 0
        )
        const bestAttempt = createMemo(() => (accuracyData().length ? Math.max(...accuracyData().map((a) => a.score)) : 0))
        const bestWeek = createMemo(() => (weeks().length ? Math.max(...weeks().map((w) => w.hours)) : 0))

        // --- U1: KPI count-up on first paint (motion-reduced safe) ---
        const [kpi, setKpi] = createSignal({ hours: 0, streak: 0, avg: 0, tests: 0 })
        let kpiAnimated = false
        // PORT-NOTE: Solid 2's createEffect splits compute (tracked reads) from
        // effect (imperative side effects + returned cleanup) — the Svelte $effect
        // body is divided accordingly; semantics are unchanged.
        createEffect(
                () => ({
                        targets: { hours: totalHours(), streak: app.streak, avg: avgScore(), tests: history().length },
                        loading: loading(),
                        reduceMotion: app.reduceMotion,
                }),
                ({ targets, loading, reduceMotion }) => {
                        if (loading) return // skeleton phase — save the first paint for real data
                        // After the first paint, live updates land instantly (no re-tween).
                        if (kpiAnimated) {
                                setKpi({ ...targets })
                                return
                        }
                        kpiAnimated = true
                        const reduced =
                                reduceMotion ||
                                (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
                        if (reduced) {
                                setKpi({ ...targets })
                                return
                        }
                        const t0 = performance.now()
                        const DUR = 700
                        let raf = 0
                        const step = (t: number) => {
                                const p = Math.min(1, (t - t0) / DUR)
                                const e = 1 - Math.pow(1 - p, 3) // easeOutCubic
                                setKpi({
                                        hours: Math.round(targets.hours * e),
                                        streak: Math.round(targets.streak * e),
                                        avg: Math.round(targets.avg * e),
                                        tests: Math.round(targets.tests * e),
                                })
                                if (p < 1) raf = requestAnimationFrame(step)
                        }
                        raf = requestAnimationFrame(step)
                        return () => cancelAnimationFrame(raf)
                }
        )

        // --- U2: export the You-vs-You report as CSV (syllabus exportCsv pattern) ---
        function exportReport() {
                const rows: (string | number)[][] = [
                        ['Project Delta — You vs. You report'],
                        ['Generated', new Date().toISOString()],
                        ['Period', period()],
                        [],
                        ['Period deltas', 'Current', `Previous (${d().prevLabel})`],
                        ['Study time (h)', (d().minutes / 60).toFixed(1), (d().prevMinutes / 60).toFixed(1)],
                        ['Active days', d().activeDays, d().prevActiveDays],
                        ['Tests taken', d().tests, d().prevTests],
                        ['Avg score (%)', d().tests ? Math.round(d().avgPct) : '—', d().prevTests ? Math.round(d().prevAvgPct) : '—'],
                        [],
                        ['Weekly totals', 'Hours', 'Active days'],
                        ...weeks().map((w) => [w.label, w.hours, w.activeDays]),
                        [],
                        ['Every test vs your past self', 'Subject', 'Score', 'Total', 'Percent', 'Delta (pp)', 'Personal best'],
                        ...comparisons().map((c) => [
                                c.name,
                                c.subject,
                                c.score,
                                c.total,
                                Math.round(c.pct),
                                c.delta === null ? 'first attempt' : c.delta.toFixed(1),
                                c.isPB ? 'PB' : '',
                        ]),
                        [],
                        ['Personal bests'],
                        ['Best test', pb().bestTest ? `${Math.round(pb().bestTest!.pct)}%` : '—', pb().bestTest?.name ?? 'no attempts yet'],
                        ['Best subject', pb().bestSubject ? `${Math.round(pb().bestSubject!.pct)}%` : '—', pb().bestSubject?.subject ?? 'no attempts yet'],
                        ['Best study day', pb().bestDay ? `${pb().bestDay!.hours}h` : '—', pb().bestDay?.date ?? '—'],
                        ['Active-day run', `${pb().longestRun}d`, `${pb().activeDays105}/105 active days`],
                        ['Lifetime (heatmap hours)', `${pb().totalHours}h`, `${app.points.toLocaleString()} pts earned`],
                ]
                const csv = rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = `you-vs-you-report-${period()}.csv`
                a.click()
                URL.revokeObjectURL(url)
                // PORT-NOTE: svelte-sonner's toast.success maps to plain toast() —
                toast('Report exported', { description: 'Your self-comparison report was saved as CSV.' })
        }

        return (
                <>
                        <Show when={!props?.embedded}>
                                <h1 class="sr-only">Analytics</h1>
                        </Show>

                        <Show
                                when={!loading()}
                                fallback={
                                        /* V0 — pre-hydration skeleton: pulse placeholders shaped like V1–V12.
                                            Offline-with-cache never lands here (persisted arrays render fully). */
                                        <div class="flex flex-col gap-4" role="status" aria-busy="true">
                                                <span class="sr-only">Loading your analytics</span>
                                                <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                                        <For each={Array.from({ length: 4 }, (_, i) => i)}>
                                                                {() => <div class="h-[76px] rounded-2xl bg-white/5 animate-pulse"></div>}
                                                        </For>
                                                </div>
                                                <div class="h-40 rounded-2xl bg-white/5 animate-pulse"></div>
                                                <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                                        <div class="h-64 rounded-2xl bg-white/5 animate-pulse lg:col-span-2"></div>
                                                        <div class="h-64 rounded-2xl bg-white/5 animate-pulse"></div>
                                                </div>
                                                <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                                        <div class="h-60 rounded-2xl bg-white/5 animate-pulse"></div>
                                                        <div class="h-60 rounded-2xl bg-white/5 animate-pulse"></div>
                                                </div>
                                                <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                                        <div class="h-60 rounded-2xl bg-white/5 animate-pulse lg:col-span-2"></div>
                                                        <div class="h-60 rounded-2xl bg-white/5 animate-pulse"></div>
                                                </div>
                                        </div>
                                }
                        >
                                <div class="flex flex-col gap-4">
                                        {/* ===================== V1 — lifetime KPI row ===================== */}
                                        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                                <KpiCard icon={Clock} label="Total Study Hours" value={kpi().hours} suffix="h" tone="text-primary" aria={`Total study hours: ${kpi().hours} hours watched`} />
                                                <KpiCard icon={Flame} label="Current Streak" value={kpi().streak} suffix="d" tone="text-white" aria={`Current streak: ${kpi().streak} days`} />
                                                <KpiCard icon={Target} label="Avg Test Score" value={history().length ? kpi().avg : '—'} suffix="%" tone="text-white/80" aria={history().length ? `Average test score: ${kpi().avg} percent across ${history().length} tests` : 'Average test score: no tests yet'} />
                                                <KpiCard icon={Award} label="Tests Taken" value={kpi().tests} suffix="" tone="text-foreground" aria={`Tests taken: ${kpi().tests}`} />
                                        </div>

                                        {/* ================ V3 — Study consistency heatmap ================= */}
                                        <GlassCard class={cn('p-4', ANIM)} style="animation-delay: 60ms">
                                                <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
                                                        <p class="text-sm font-medium flex items-center gap-2"><CalendarDays class="size-4 text-primary" aria-hidden="true" /> Study Consistency</p>
                                                        <span class="text-[12px] text-muted-foreground">Last 15 weeks · hover a day for details</span>
                                                </div>
                                                <div class="overflow-x-auto scroll-none pb-1">
                                                        <StudyHeatmap />
                                                </div>
                                                <div class="flex items-center gap-1.5 mt-3 text-[12px] text-muted-foreground flex-wrap">
                                                        Less
                                                        <span class="size-[11px] rounded-[3px] bg-white/[0.05]" aria-hidden="true"></span>
                                                        <span class="size-[11px] rounded-[3px] bg-white/20" aria-hidden="true"></span>
                                                        <span class="size-[11px] rounded-[3px] bg-white/40" aria-hidden="true"></span>
                                                        <span class="size-[11px] rounded-[3px] bg-white/65" aria-hidden="true"></span>
                                                        <span class="size-[11px] rounded-[3px] bg-white/90" aria-hidden="true"></span>
                                                        More
                                                        {/* U4: the shared grid is role="img" — speak the headline numbers */}
                                                        <span class="sr-only">
                                                                {pb().activeDays105} active days in the last {studyHeatmap().length} days · current run {app.streak} days
                                                        </span>
                                                </div>
                                        </GlassCard>

                                        {/* ============ V4 + V5 — daily hours (area) & completion ========== */}
                                        <div class={cn('grid grid-cols-1 lg:grid-cols-3 gap-4', ANIM)} style="animation-delay: 100ms">
                                                {/* Study hours area */}
                                                <GlassCard class="p-4 lg:col-span-2">
                                                        <div class="flex items-center justify-between mb-3">
                                                                <p class="text-sm font-medium flex items-center gap-2"><Activity class="size-4 text-primary" aria-hidden="true" /> Daily Study Hours</p>
                                                                <span class="text-[12px] text-muted-foreground">Last 30 days</span>
                                                        </div>
                                                        <div class="h-56">
                                                                <Show
                                                                        when={studyHours().length === 0}
                                                                        fallback={<AreaChart data={studyHours()} xKey="day" yKey="hours" suffix="h" xTickInterval={4} />}
                                                                >
                                                                        <div class="h-full grid place-items-center">
                                                                                <p class="text-xs text-muted-foreground">No study data yet — your daily hours will chart here.</p>
                                                                        </div>
                                                                </Show>
                                                        </div>
                                                        <span class="sr-only">Daily study hours over the last {studyHours().length} days, averaging {hoursAvg()} hours per day.</span>
                                                </GlassCard>

                                                {/* Subject completion radial */}
                                                <GlassCard class="p-4">
                                                        <p class="text-sm font-medium mb-3 flex items-center gap-2"><BookOpen class="size-4 text-primary" aria-hidden="true" /> Subject Completion</p>
                                                        <div class="h-56">
                                                                <RadialBarChart data={subjectBars()} suffix="%" />
                                                        </div>
                                                        <div class="flex flex-wrap gap-2 mt-1">
                                                                <For each={subjectBars()}>
                                                                        {(s) => (
                                                                                <span class="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                                                                                        <span class="size-2 rounded-full" style={`background: ${s.fill}`} aria-hidden="true"></span> {s.subject} {s.value}%
                                                                                </span>
                                                                        )}
                                                                </For>
                                                        </div>
                                                </GlassCard>
                                        </div>

                                        {/* ============ V6 + V7 — score trend (line) & mastery ============ */}
                                        <div class={cn('grid grid-cols-1 lg:grid-cols-2 gap-4', ANIM)} style="animation-delay: 140ms">
                                                {/* Score trend */}
                                                <GlassCard class="p-4">
                                                        <div class="flex items-center justify-between mb-3">
                                                                <p class="text-sm font-medium flex items-center gap-2"><TrendingUp class="size-4 text-primary" aria-hidden="true" /> Test Score Trend</p>
                                                                <span class="text-[12px] text-muted-foreground">Recent attempts</span>
                                                        </div>
                                                        <div class="h-52">
                                                                <Show
                                                                        when={accuracyData().length === 0}
                                                                        fallback={<LineChart data={accuracyData()} xKey="t" yKey="score" yDomain={[0, 100]} suffix="%" stroke="oklch(0.72 0 0)" />}
                                                                >
                                                                        <div class="h-full grid place-items-center">
                                                                                <p class="text-xs text-muted-foreground">No attempts yet — your score trend will chart here.</p>
                                                                        </div>
                                                                </Show>
                                                        </div>
                                                        <span class="sr-only">Score trend across the last {accuracyData().length} attempts, best {bestAttempt()} percent. Scores are percentages of 100.</span>
                                                </GlassCard>

                                                {/* Per-subject mastery bars */}
                                                <GlassCard class="p-4">
                                                        <p class="text-sm font-medium mb-3 flex items-center gap-2"><Target class="size-4 text-primary" aria-hidden="true" /> Subject Mastery</p>
                                                        <div class="space-y-3 mt-4">
                                                                <For each={SUBJECTS().slice(0, 5)}>
                                                                        {(s) => {
                                                                                const v = () => Math.round((subjectProgress()[s.id] ?? 0) * 100)
                                                                                return (
                                                                                        <div class="flex items-center gap-3">
                                                                                                <span class="w-28 text-xs text-muted-foreground truncate">{s.name}</span>
                                                                                                <span class="flex-1 h-2 rounded-full bg-white/5 overflow-hidden" aria-hidden="true">
                                                                                                        <span class="block h-full rounded-full transition-all" style={`width: ${v()}%; background: ${s.color}`}></span>
                                                                                                </span>
                                                                                                <span class="w-9 text-right text-xs tabular">{v()}%</span>
                                                                                        </div>
                                                                                )
                                                                        }}
                                                                </For>
                                                        </div>
                                                </GlassCard>
                                        </div>

                                        {/* ========== You vs. You — merged from the Progress subsystem ===== */}
                                        <div class={cn('flex items-end justify-between flex-wrap gap-3 mt-1', ANIM)} style="animation-delay: 180ms">
                                                <div>
                                                        <h2 class="text-xl font-light tracking-tight flex items-center gap-2">
                                                                <UserRound class="size-5 text-primary" aria-hidden="true" /> You vs. You
                                                        </h2>
                                                        <p class="text-xs text-muted-foreground mt-0.5">
                                                                The only fair comparison — every number below measures you against your own past, nobody else.
                                                        </p>
                                                </div>
                                                <div class="flex items-center gap-3">
                                                        <div class="flex items-center gap-1.5" role="group" aria-label="Comparison period">
                                                                <For each={PERIODS}>
                                                                        {(p) => (
                                                                                <Pill
                                                                                        active={period() === p.id}
                                                                                        onclick={() => { setPeriod(p.id) }}
                                                                                        aria-pressed={period() === p.id ? 'true' : 'false'}
                                                                                        class={focusRing}
                                                                                >
                                                                                        {p.label}
                                                                                </Pill>
                                                                        )}
                                                                </For>
                                                        </div>
                                                        {/* U2 — export the self-comparison report (syllabus CSV pattern) */}
                                                        <button
                                                                onClick={exportReport}
                                                                class={cn('flex items-center gap-2 rounded-full bg-white/5 border border-border px-4 py-2 text-xs hover:bg-white/10', focusRing)}
                                                                aria-label="Export your You versus You report as CSV"
                                                        >
                                                                <Download class="size-3.5" aria-hidden="true" /> Export CSV
                                                        </button>
                                                </div>
                                        </div>

                                        {/* ============ V2 — period deltas: this window vs YOUR last ======= */}
                                        <div class={cn('grid grid-cols-2 lg:grid-cols-4 gap-4', ANIM)} style="animation-delay: 220ms">
                                                <DeltaCard
                                                        icon={Clock}
                                                        label="Study time"
                                                        value={`${(d().minutes / 60).toFixed(1)}h`}
                                                        prev={`was ${(d().prevMinutes / 60).toFixed(1)}h ${d().prevLabel}`}
                                                        delta={d().minutes - d().prevMinutes}
                                                        format={(v) => `${v > 0 ? '+' : '−'}${Math.abs(v / 60).toFixed(1)}h`}
                                                        deltaNeutral={false}
                                                        aria={`Study time ${period()}: ${(d().minutes / 60).toFixed(1)} hours, ${d().minutes - d().prevMinutes >= 0 ? 'up' : 'down'} ${Math.abs(d().minutes - d().prevMinutes) / 60} hours from ${d().prevLabel}`}
                                                        empty={noSelfData()}
                                                />
                                                <DeltaCard
                                                        icon={CalendarCheck}
                                                        label="Active days"
                                                        value={`${d().activeDays}`}
                                                        prev={`was ${d().prevActiveDays} ${d().prevLabel}`}
                                                        delta={d().activeDays - d().prevActiveDays}
                                                        format={(v) => `${v > 0 ? '+' : '−'}${Math.abs(v)} day${Math.abs(v) === 1 ? '' : 's'}`}
                                                        deltaNeutral={false}
                                                        aria={`Active days ${period()}: ${d().activeDays}, ${d().activeDays - d().prevActiveDays >= 0 ? 'up' : 'down'} ${Math.abs(d().activeDays - d().prevActiveDays)} from ${d().prevLabel}`}
                                                        empty={noSelfData()}
                                                />
                                                <DeltaCard
                                                        icon={ClipboardCheck}
                                                        label="Tests taken"
                                                        value={`${d().tests}`}
                                                        prev={`was ${d().prevTests} ${d().prevLabel}`}
                                                        delta={d().tests - d().prevTests}
                                                        format={(v) => `${v > 0 ? '+' : '−'}${Math.abs(v)}`}
                                                        deltaNeutral={false}
                                                        aria={`Tests taken ${period()}: ${d().tests}, ${d().tests - d().prevTests >= 0 ? 'up' : 'down'} ${Math.abs(d().tests - d().prevTests)} from ${d().prevLabel}`}
                                                        empty={noSelfData()}
                                                />
                                                <DeltaCard
                                                        icon={Target}
                                                        label="Avg score"
                                                        value={d().tests ? `${Math.round(d().avgPct)}%` : '—'}
                                                        prev={d().prevTests ? `was ${Math.round(d().prevAvgPct)}% ${d().prevLabel}` : `no tests ${d().prevLabel}`}
                                                        delta={d().tests && d().prevTests ? d().avgPct - d().prevAvgPct : 0}
                                                        format={(v) => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} pp`}
                                                        deltaNeutral={!d().tests || !d().prevTests}
                                                        aria={`Average score ${period()}: ${d().tests ? `${Math.round(d().avgPct)} percent` : 'no tests'}, previous ${d().prevLabel}: ${d().prevTests ? `${Math.round(d().prevAvgPct)} percent` : 'no tests'}`}
                                                        empty={noSelfData()}
                                                />
                                        </div>

                                        {/* ============ V8 + V9 — weekly rhythm & subject momentum ========= */}
                                        <div class={cn('grid grid-cols-1 lg:grid-cols-3 gap-4', ANIM)} style="animation-delay: 260ms">
                                                {/* Weekly rhythm: your last weeks against your own average */}
                                                <GlassCard class="p-4 lg:col-span-2">
                                                        <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
                                                                <p class="text-sm font-medium flex items-center gap-2">
                                                                        <CalendarDays class="size-4 text-primary" aria-hidden="true" /> Your last {weeks().length} week{weeks().length === 1 ? '' : 's'}
                                                                </p>
                                                                <span class="text-[12px] text-muted-foreground">dashed line = your own {Math.round(weekAvg() * 10) / 10}h weekly average</span>
                                                        </div>
                                                        <Show
                                                                when={weeks().length === 0}
                                                                fallback={
                                                                        <>
                                                                                <div class="h-56">
                                                                                        <BarChart
                                                                                                data={weeks()}
                                                                                                xKey="label"
                                                                                                yKey="hours"
                                                                                                referenceLine={weekAvg()}
                                                                                                tooltipLabel={(wk) => `Week of ${wk.label}`}
                                                                                                tooltipDetail={(wk) => `${wk.hours}h · ${wk.activeDays} active day${wk.activeDays === 1 ? '' : 's'}`}
                                                                                        />
                                                                                </div>
                                                                                <span class="sr-only">Study hours across your last {weeks().length} weeks, averaging {Math.round(weekAvg() * 10) / 10} hours, best week {bestWeek()} hours.</span>
                                                                        </>
                                                                }
                                                        >
                                                                {/* brief V8 trap: never render "Your last 0 weeks" over bare axes */}
                                                                <div class="h-56 grid place-items-center">
                                                                        <p class="text-xs text-muted-foreground">No heatmap data yet — your weekly rhythm will chart here.</p>
                                                                </div>
                                                        </Show>
                                                </GlassCard>

                                                {/* Subject momentum: last-3 vs prior-3, per subject */}
                                                <GlassCard class="p-4">
                                                        <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
                                                                <p class="text-sm font-medium flex items-center gap-2"><Flame class="size-4 text-primary" aria-hidden="true" /> Subject momentum</p>
                                                                <span class="text-[12px] text-muted-foreground">last 3 vs the 3 before</span>
                                                        </div>
                                                        <Show
                                                                when={momentum().length === 0}
                                                                fallback={
                                                                        <div class="space-y-3 mt-4">
                                                                                <For each={momentum()}>
                                                                                        {(m) => (
                                                                                                <div class="flex items-center gap-3">
                                                                                                        <span class="w-20 text-xs text-muted-foreground truncate">{m.subject}</span>
                                                                                                        <span class="flex-1 h-2 rounded-full bg-white/5 overflow-hidden" aria-hidden="true">
                                                                                                                <span class="block h-full rounded-full bg-white/70 transition-all" style={`width: ${Math.min(100, m.recent ?? 0)}%`}></span>
                                                                                                        </span>
                                                                                                        <span class="w-10 text-right text-xs tabular">{m.recent !== null ? `${Math.round(m.recent)}%` : '—'}</span>
                                                                                                        <span
                                                                                                                class={cn(
                                                                                                                        'w-16 text-right text-[12px] tabular flex items-center gap-0.5 justify-end',
                                                                                                                        m.delta > 0.05 ? 'text-primary' : m.delta < -0.05 ? 'text-white/50' : 'text-muted-foreground'
                                                                                                                )}
                                                                                                                title={m.before !== null ? `was ${Math.round(m.before)}%` : undefined}
                                                                                                        >
                                                                                                                <Show when={m.before !== null}>
                                                                                                                        <Show when={m.delta > 0.05} fallback={<Show when={m.delta < -0.05}><ArrowDownRight class="size-3" aria-hidden="true" /></Show>}>
                                                                                                                                <ArrowUpRight class="size-3" aria-hidden="true" />
                                                                                                                        </Show>
                                                                                                                </Show>
                                                                                                                {m.before !== null ? `${m.delta > 0 ? '+' : ''}${m.delta.toFixed(0)}` : '—'}
                                                                                                        </span>
                                                                                                </div>
                                                                                        )}
                                                                                </For>
                                                                        </div>
                                                                }
                                                        >
                                                                <p class="text-xs text-muted-foreground py-4">No attempts yet.</p>
                                                        </Show>
                                                </GlassCard>
                                        </div>

                                        {/* ========= V10 + V11 — every test vs your past self & PBs ======== */}
                                        <div class={cn('grid grid-cols-1 lg:grid-cols-3 gap-4', ANIM)} style="animation-delay: 300ms">
                                                {/* Every test vs your past self */}
                                                <GlassCard class="p-4 lg:col-span-2">
                                                        <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
                                                                <p class="text-sm font-medium flex items-center gap-2">
                                                                        <UserRound class="size-4 text-primary" aria-hidden="true" /> Every test vs your past self
                                                                </p>
                                                                <span class="text-[12px] text-muted-foreground">delta vs the average of your previous attempts · star = new personal best</span>
                                                        </div>
                                                        <Show
                                                                when={comparisons().length === 0}
                                                                fallback={
                                                                        /* U4: real list semantics; rows are non-interactive by design */
                                                                        <ul class="max-h-72 overflow-y-auto scroll-area -mx-1 px-1">
                                                                                <For each={comparisons()}>
                                                                                        {(c) => (
                                                                                                <li
                                                                                                        class={cn('flex items-center gap-3 py-2.5 px-2 rounded-lg border-b border-border/40 last:border-0', c.isPB && 'bg-white/[0.04]')}
                                                                                                        aria-label={`${c.name}, ${c.subject}, ${Math.round(c.pct)} percent, ${dayLabel(c.daysAgo)}, ${c.delta === null ? 'first attempt' : `${c.delta >= 0 ? 'up' : 'down'} ${Math.abs(c.delta).toFixed(1)} points versus your previous average`}${c.isPB ? ', personal best' : ''}`}
                                                                                                >
                                                                                                        <span
                                                                                                                class={cn(
                                                                                                                        'grid place-items-center size-9 rounded-lg shrink-0 tabular text-[12px] font-medium',
                                                                                                                        c.isPB ? 'bg-white text-black' : 'bg-white/5 border border-border text-white/80'
                                                                                                                )}
                                                                                                                title={c.isPB ? 'Personal best at the time' : undefined}
                                                                                                        >
                                                                                                                {Math.round(c.pct)}%
                                                                                                        </span>
                                                                                                        <div class="min-w-0 flex-1">
                                                                                                                <p class="text-sm truncate flex items-center gap-1.5">
                                                                                                                        {c.name}
                                                                                                                        <Show when={c.isPB}>
                                                                                                                                <span class="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/25 px-1.5 py-px text-[12px] uppercase tracking-wider text-white">
                                                                                                                                        <Trophy class="size-2.5" aria-hidden="true" /> PB
                                                                                                                                </span>
                                                                                                                        </Show>
                                                                                                                </p>
                                                                                                                <p class="text-[12px] text-muted-foreground">
                                                                                                                        {c.subject} · {c.score}/{c.total} · {dayLabel(c.daysAgo)}
                                                                                                                        {c.prevAvg !== null && <> · was avg {Math.round(c.prevAvg)}%</>}
                                                                                                                </p>
                                                                                                        </div>
                                                                                                        <Show
                                                                                                                when={c.delta !== null}
                                                                                                                fallback={<span class="text-[12px] text-muted-foreground shrink-0">first attempt</span>}
                                                                                                        >
                                                                                                                <span
                                                                                                                        class={cn(
                                                                                                                                'flex items-center gap-1 text-xs font-medium tabular shrink-0',
                                                                                                                                c.delta! > 0.05 ? 'text-primary' : c.delta! < -0.05 ? 'text-white/50' : 'text-muted-foreground'
                                                                                                                        )}
                                                                                                                >
                                                                                                                        <Show when={c.delta! > 0.05} fallback={<Show when={c.delta! < -0.05}><ArrowDownRight class="size-3.5" aria-hidden="true" /></Show>}>
                                                                                                                                <ArrowUpRight class="size-3.5" aria-hidden="true" />
                                                                                                                        </Show>
                                                                                                                        {c.delta! > 0 ? '+' : ''}{c.delta!.toFixed(1)} pp
                                                                                                                </span>
                                                                                                        </Show>
                                                                                                </li>
                                                                                        )}
                                                                                </For>
                                                                        </ul>
                                                                }
                                                        >
                                                                <p class="text-xs text-muted-foreground py-6 text-center">Attempt a test to start your self-comparison history.</p>
                                                        </Show>
                                                </GlassCard>

                                                {/* Personal bests board */}
                                                <GlassCard class="p-4">
                                                        <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
                                                                <p class="text-sm font-medium flex items-center gap-2"><Trophy class="size-4 text-primary" aria-hidden="true" /> Personal bests</p>
                                                                <span class="text-[12px] text-muted-foreground">yours alone</span>
                                                        </div>
                                                        <div class="grid grid-cols-2 gap-3">
                                                                <PbTile
                                                                        title="Best test"
                                                                        value={pb().bestTest ? `${Math.round(pb().bestTest!.pct)}%` : '—'}
                                                                        sub={pb().bestTest ? `${pb().bestTest!.name} · ${dayLabel(pb().bestTest!.daysAgo)}` : 'no attempts yet'}
                                                                />
                                                                <PbTile title="Best subject" value={pb().bestSubject ? `${Math.round(pb().bestSubject!.pct)}%` : '—'} sub={pb().bestSubject ? pb().bestSubject!.subject : 'no attempts yet'} />
                                                                <PbTile title="Best study day" value={pb().bestDay ? `${pb().bestDay!.hours}h` : '—'} sub={pb().bestDay ? pb().bestDay!.date : '—'} />
                                                                <PbTile title="Active-day run" value={`${pb().longestRun}d`} sub={`${pb().activeDays105}/105 active days`} />
                                                        </div>
                                                        <div class="mt-3 flex items-center gap-2 rounded-xl bg-white/[0.03] border border-border p-3">
                                                                <Flame class="size-4 text-primary shrink-0" aria-hidden="true" />
                                                                <p class="text-[12px] text-muted-foreground leading-relaxed">
                                                                        Lifetime: <span class="text-foreground font-medium tabular">{pb().totalHours}h</span> studied ·
                                                                        <span class="text-foreground font-medium tabular">{app.points.toLocaleString()}</span> pts earned — both are yours alone.
                                                                </p>
                                                        </div>
                                                </GlassCard>
                                        </div>

                                        {/* --- Achievements: milestones you can only take from yourself --- */}
                                        <div class={ANIM} style="animation-delay: 340ms">
                                                <AchievementsSection />
                                        </div>
                                </div>
                        </Show>
                </>
        )
}
