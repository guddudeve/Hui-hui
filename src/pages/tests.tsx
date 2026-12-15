// ============================================================================
// /tests — the Test Center (practice engine). Rebuild #6 per the user's order.
// Legacy reference: src/lib/_legacy/pages/tests.svelte (778 lines, 5 views),
// ported faithfully. Spec: src/features/tests/CONTRACT.md + UI-BRIEF.md.
// ============================================================================
// SPLIT (task-sanctioned; legacy was 778L): the view markup lives in three
// presentational children under src/features/tests/ —
//   AttemptView.tsx  (attempt + paper skeleton + error/retry + palette)
//   ResultsView.tsx  (score ring + stat cards, count-up upgrade)
//   AnalysisView.tsx (subject bars + per-question review pills)
// All state is hoisted HERE exactly like legacy; children talk back via
// callbacks. The submit-once store effect stays on this page.
//
// DECISIONS (brief open questions — documented for the coordinator):
// - Submit confirm ADDED (contract-mandated; legacy wired Submit straight
//   through). Timer auto-submit skips the confirm (brief Flow E).
// - Exit guard: the in-page "Exit test" button asks before discarding a
//   started attempt (legacy exited silently). If nothing was answered or
//   marked it still exits immediately — no nagging on a fresh paper.
// - GLOBAL tab shortcuts (1–5, ←/→, P, N) remain UNGUARDED during an
//   attempt — guarding them needs a layout/store change (out of this page's
//   files). Raised in the worklog for a future round.
// - Attempt-only keyboard shortcuts use [ / ] (question nav) and M (mark):
//   ←/→ and digits are owned by the layout's global shortcuts, so they are
//   deliberately NOT reused here.
// - Timer expiring while the paper failed to load discards the attempt
//   (no bogus 0/0 history row — the empty-paper auto-submit trap) and the
//   error state swaps Retry for "Back to tests".
// - 30-question cap kept (totals = served × 4, at most 120) — legacy-true.
// - Double numbering ("Question 3 of 30" + "Q3." in text) kept — legacy-true.
// ============================================================================
// PORT-NOTE: svelte-sonner's toast.success → toast(msg, { description }).
import { toast } from '@/lib/toast'
import { Match, Show, Switch, For, createEffect, createMemo, createSignal, onSettled, untrack } from 'solid-js'
import type { JSX } from '@solidjs/web'
import {
        ArrowLeft, Check, ChevronRight, Clock, FileText, Grid3x3,
        History, Send, Target, Timer, TrendingDown, TrendingUp,
} from '@/components/icons'
import { GlassCard, Pill, EmptyState, SearchInput } from '@/components/ui'
import { app } from '@/state/store.solid'
import type { TestItem, Question } from '@/data/content/content-types'
import { buildQuestions } from '@/data/content/mock-data'
import type { HistoryRow } from '@/state/store'
import { cn } from '@/lib/utils'
import type { ResultData, View } from '@/features/tests/types'
import AttemptView from '@/features/tests/AttemptView'
import ResultsView from '@/features/tests/ResultsView'
import AnalysisView from '@/features/tests/AnalysisView'

export default function TestsPage(): JSX.Element {
        const [view, setView] = createSignal<View>('available')
        const [activeTest, setActiveTest] = createSignal<TestItem | null>(null)
        const [lastResult, setLastResult] = createSignal<ResultData | null>(null)
        const [analysisRow, setAnalysisRow] = createSignal<HistoryRow | null>(null)

        // ---- Attempt guard: while a paper is on screen (attempt view incl. its
        // loading/error sub-states) the layout's global keyboard shortcuts are
        // suppressed, so a stray number/arrow/P/N press can't navigate away and
        // destroy the attempt. Cleanup covers BOTH view changes and unmount
        // (e.g. browser back) — the flag can never stick. ----
        // PORT-NOTE: Solid 2's createEffect takes (compute, apply) — compute tracks
        // the deps, apply runs the side effect (same for every effect below).
        createEffect(
                () => view(),
                (v) => {
                        // apply runs untracked — the compute already tracked `view()`;
                        // untrack marks the action reads as intentional (STRICT_READ_UNTRACKED).
                        untrack(() => app.setAttemptActive(v === 'attempt'))
                        return () => untrack(() => app.setAttemptActive(false))
                },
        )

        // ---- Attempt state — hoisted (legacy comment: the React page remounted
        // <AttemptView> per attempt; here startAttempt() performs the same reset). ----
        const [questions, setQuestions] = createSignal<Question[] | null>(null)
        const [idx, setIdx] = createSignal(0)
        const [answers, setAnswers] = createSignal<Record<number, number>>({})
        const [marked, setMarked] = createSignal<Record<number, boolean>>({})
        const [visited, setVisited] = createSignal<Record<number, boolean>>({})
        const [secondsLeft, setSecondsLeft] = createSignal(0)
        const [saved, setSaved] = createSignal(false)
        const [palette, setPalette] = createSignal(true)
        const [saveTick, setSaveTick] = createSignal(0) // bumps on every answer/mark mutation (autosave indicator)
        const [retryTick, setRetryTick] = createSignal(0) // bumps on Retry — re-runs the paper fetch
        let resultSaved = false // submit-once guard per attempt (non-reactive on purpose)

        // ---- Confirm dialogs (submit + exit attempt) ----
        const [confirmSubmit, setConfirmSubmit] = createSignal(false)
        const [confirmExit, setConfirmExit] = createSignal(false)
        let dialogActionRef: HTMLButtonElement | undefined

        // ---- Available — filter continuity (Task 43): type / difficulty / sort
        // survive tab switches and reloads via a tiny localStorage key — deliberately
        // NOT in the zustand persist (view prefs don't belong in cloud snapshots). ----
        const FILTERS_KEY = 'delta-tests-filters-v1'
        type SortKey = 'deadline' | 'name' | 'questions'
        const [type, setType] = createSignal<string>('All')
        const types = createMemo(() => ['All', ...Array.from(new Set(app.tests.map((t) => t.type)))])
        const [query, setQuery] = createSignal('')
        const [diff, setDiff] = createSignal<string>('All')
        const DIFFS = ['All', 'Easy', 'Moderate', 'Hard']
        const [sort, setSort] = createSignal<SortKey>('deadline')
        const SORTS: Array<[SortKey, string]> = [
                ['deadline', 'Deadline first'],
                ['name', 'Name A–Z'],
                ['questions', 'Most questions'],
        ]

        // Restore saved filters (guarded — corrupt/absent values fall back to defaults)
        try {
                const savedFilters = JSON.parse(localStorage.getItem(FILTERS_KEY) ?? '{}') as {
                        type?: string
                        diff?: string
                        sort?: SortKey
                }
                if (savedFilters.type && untrack(() => types()).includes(savedFilters.type)) setType(savedFilters.type)
                if (savedFilters.diff && DIFFS.includes(savedFilters.diff)) setDiff(savedFilters.diff)
                if (savedFilters.sort && SORTS.some(([v]) => v === savedFilters.sort)) setSort(savedFilters.sort)
        } catch {
                /* first run or disabled storage — defaults stand */
        }

        createEffect(
                () => types(),
                (list) => {
                        if (!list.includes(untrack(() => type()))) setType('All')
                },
        )

        // Persist on every change
        createEffect(
                () => ({ type: type(), diff: diff(), sort: sort() }),
                (f) => localStorage.setItem(FILTERS_KEY, JSON.stringify(f)),
        )

        // Tests you've already attempted (history rows carry the test name) —
        // shown as a subtle badge so retakes are a choice, not a surprise.
        const attemptedNames = createMemo(() => new Set(app.history.map((h) => h.name)))

        const testList = createMemo(() => {
                let list = type() === 'All' ? app.tests : app.tests.filter((t) => t.type === type())
                const q = query().trim().toLowerCase()
                if (q) list = list.filter((t) => t.name.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q))
                if (diff() !== 'All') list = list.filter((t) => t.difficulty === diff())
                const sorted = [...list]
                if (sort() === 'deadline') {
                        // No-deadline papers sink to the bottom; urgent ones float up.
                        sorted.sort((a, b) => {
                                const da = a.deadlineHours ?? Number.POSITIVE_INFINITY
                                const db = b.deadlineHours ?? Number.POSITIVE_INFINITY
                                return da - db
                        })
                } else if (sort() === 'name') {
                        sorted.sort((a, b) => a.name.localeCompare(b.name))
                } else {
                        sorted.sort((a, b) => b.questionCount - a.questionCount)
                }
                return sorted
        })

        // ---- Results / analysis deriveds live in ResultsView / AnalysisView ----

        const answeredCount = createMemo(() => Object.keys(answers()).length)

        // ---- Analysis ---- handled inside AnalysisView (result/row props).

        function startAttempt(t: TestItem) {
                setActiveTest(t)
                setView('attempt')
                // reset per-attempt state (the legacy attempt view remounted fresh)
                setQuestions(null)
                setIdx(0)
                setAnswers({})
                setMarked({})
                setVisited({ 0: true })
                setSecondsLeft(t.durationMin * 60)
                setSaved(false)
                setPalette(true)
                setSaveTick(0)
                resultSaved = false
                setConfirmSubmit(false)
                setConfirmExit(false)
        }

        // FRONTEND-ONLY: the paper is assembled client-side from the bundled
        // question bank — the same Physics → Chemistry → Maths rotation the
        // former /api/questions endpoint served. Synchronous, always available.
        // Capped at 30 "to keep the attempt UI snappy" (legacy; brief §7.10).
        createEffect(
                () => {
                        const test = activeTest()
                        if (view() !== 'attempt' || !test) return null
                        void retryTick() // re-run on Retry
                        return { test, count: Math.min(test.questionCount, 30) }
                },
                (v) => {
                        if (v === null) return
                        const subjectPool =
                                v.test.subject && v.test.subject !== 'Full Syllabus'
                                        ? [v.test.subject]
                                        : app.subjects.map((s) => s.name)
                        setQuestions(buildQuestions(v.count, subjectPool))
                },
        )

        function retryFetch() {
                setQuestions(null)
                setRetryTick((n) => n + 1)
        }

        // Countdown — runs through S-loading and S-error (starts at startAttempt),
        // survives question navigation, stops when the view leaves 'attempt'.
        // TRAP FIXED (brief §7.2): a zero-length paper ([] during S-error) is NOT
        // submittable — legacy auto-submitted a bogus 0/0 row when the clock died
        // offline. With a real paper, expiry auto-submits WITHOUT the confirm.
        // PORT-NOTE: questions() is tracked for the whole attempt here (the two-arg
        // compute reads deps up front) — the only observable difference is the 1 s
        // interval being recreated when the paper lands mid-attempt; no state or
        // timing change. The expired-paper auto-submit re-check is preserved.
        createEffect(
                () => {
                        if (view() !== 'attempt') return null
                        return { left: secondsLeft(), qs: questions() }
                },
                (v) => {
                        if (v === null) return
                        if (v.left <= 0) {
                                if (v.qs !== null && v.qs.length > 0) handleSubmit()
                                return
                        }
                        const iv = setInterval(() => setSecondsLeft((s) => s - 1), 1000)
                        return () => clearInterval(iv)
                },
        )

        // Auto-save indicator — cosmetic only (nothing is written anywhere; answers
        // live in this component's state for the duration of the attempt).
        createEffect(
                () => {
                        if (view() !== 'attempt') return null
                        void saveTick()
                        return true
                },
                (v) => {
                        if (v === null) return
                        setSaved(false)
                        const t = setTimeout(() => setSaved(true), 600)
                        return () => clearTimeout(t)
                },
        )

        // Submit to the store once per attempt — the action awards points scaled by
        // the score fraction, pushes the test + milestone notifications and runs
        // checkAchievements (store.ts). History persists locally (zustand persist).
        createEffect(
                () => {
                        const result = lastResult()
                        if (view() !== 'results' || !result) return null
                        return result
                },
                (result) => {
                        if (result === null) return
                        if (resultSaved) return
                        resultSaved = true
                        app.submitTest({
                                name: result.test.name,
                                type: result.test.type,
                                subject: result.test.subject,
                                score: result.score,
                                total: result.total,
                                timeTaken: result.timeTaken,
                                trend: 0,
                        })
                },
        )

        function go(n: number) {
                const qs = questions()
                if (!qs) return
                const next = Math.max(0, Math.min(qs.length - 1, n))
                setIdx(next)
                setVisited((v) => ({ ...v, [next]: true }))
        }

        function answer(i: number, oi: number) {
                setAnswers((a) => ({ ...a, [i]: oi }))
                setSaveTick((n) => n + 1)
        }

        function clearAnswer(i: number) {
                setAnswers((a) => {
                        const next = { ...a }
                        delete next[i]
                        return next
                })
                setSaveTick((n) => n + 1)
        }

        function toggleMark(i: number) {
                setMarked((m) => ({ ...m, [i]: !m[i] }))
                setSaveTick((n) => n + 1)
        }

        // Submit is confirm-guarded via requestSubmit() (the dialog below); the
        // timer's auto-submit path calls handleSubmit() directly (Flow E decision).
        function requestSubmit() {
                setConfirmSubmit(true)
        }

        function handleSubmit() {
                const qs = questions()
                const test = activeTest()
                if (!qs || !test || qs.length === 0) return
                const ans = answers()
                let correct = 0
                let wrong = 0
                qs.forEach((qq, i) => {
                        if (ans[i] === undefined) return
                        if (ans[i] === qq.correctIndex) correct++
                        else wrong++
                })
                const unattempted = qs.length - correct - wrong
                const score = correct * 4 - wrong // JEE marking
                const scaledTotal = qs.length * 4
                toast('Test submitted', {
                        description: `Scored ${Math.max(0, score)}/${scaledTotal} — ${correct} correct · ${wrong} wrong · ${unattempted} skipped`,
                })
                setLastResult({
                        test,
                        questions: qs,
                        answers: { ...ans },
                        marked: { ...marked() },
                        correct,
                        wrong,
                        unattempted,
                        score: Math.max(0, score),
                        total: scaledTotal,
                        timeTaken: Math.round((test.durationMin * 60 - secondsLeft()) / 60),
                })
                setConfirmSubmit(false)
                setView('results')
        }

        // Exit guard (in-page): leaving discards the attempt — ask only when there
        // is something to lose (answers or marks); a fresh/loading/failed paper
        // exits straight back, no nag. Global shortcuts stay unguarded (see header).
        function requestExit() {
                const hasProgress = Object.keys(answers()).length > 0 || Object.values(marked()).some(Boolean)
                const qs = questions()
                if (view() === 'attempt' && qs !== null && qs.length > 0 && hasProgress) {
                        setConfirmExit(true)
                } else {
                        setView('available')
                }
        }

        // Confirm dialogs: Esc cancels, focus lands on the safe action.
        createEffect(
                () => confirmSubmit() || confirmExit(),
                (open) => {
                        if (!open) return
                        const onKey = (e: KeyboardEvent) => {
                                if (e.key === 'Escape') {
                                        setConfirmSubmit(false)
                                        setConfirmExit(false)
                                }
                        }
                        window.addEventListener('keydown', onKey)
                        // PORT-NOTE: Svelte's tick() removed — Solid settles the DOM before
                        // effects run, so the ref is already assigned when this effect fires.
                        dialogActionRef?.focus()
                        return () => window.removeEventListener('keydown', onKey)
                },
        )

        // Attempt shortcuts (upgrade): [ / ] navigate questions, M toggles the mark.
        // Guarded while typing and while a confirm dialog is open. ←/→ and digits
        // are deliberately NOT used — the layout's global shortcuts own them.
        function onAttemptKey(e: KeyboardEvent) {
                if (view() !== 'attempt' || confirmSubmit() || confirmExit()) return
                const qs = questions()
                if (!qs || qs.length === 0) return
                const el = document.activeElement as HTMLElement | null
                if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
                if (e.metaKey || e.ctrlKey || e.altKey) return
                if (e.key === ']') {
                        e.preventDefault()
                        go(idx() + 1)
                } else if (e.key === '[') {
                        e.preventDefault()
                        go(idx() - 1)
                } else if (e.key.toLowerCase() === 'm') {
                        e.preventDefault()
                        toggleMark(idx())
                }
        }

        // PORT-NOTE: <svelte:window onkeydown={onAttemptKey} /> → a window listener
        // registered at settle time and removed on cleanup (same lifecycle).
        onSettled(() => {
                window.addEventListener('keydown', onAttemptKey)
                return () => window.removeEventListener('keydown', onAttemptKey)
        })

        return (
                <>
                        <h1 class="sr-only">Test Center</h1>

                        <div class="h-full">
                                <Switch>
                                        <Match when={view() === 'available'}>
                                                <div class="h-full flex flex-col gap-4">
                                                        {/* No page header (Task 23) — actions right-aligned */}
                                                        <div class="flex items-end justify-between gap-3">
  <div class="min-w-0">
    <h2 class="text-[15px] font-semibold tracking-tight">Available tests</h2>
    <p class="mt-0.5 text-[12px] text-muted-foreground">Pick a paper, start the timer, review your analysis.</p>
  </div>
                                                                <button onClick={() => setView('history')} class="flex shrink-0 items-center gap-2 rounded-lg bg-white/5 border border-border px-3.5 py-2 text-[13px] font-medium hover:bg-white/10 transition-colors">
                                                                        <History class="size-4" /> Test History
                                                                </button>
                                                        </div>

                                                        <div class="flex items-center gap-2 flex-wrap justify-between">
                                                                <div class="flex items-center gap-2 flex-wrap">
                                                                        <For each={types()}>
                                                                                {(t) => (
                                                                                        <Pill active={type() === t} onclick={() => setType(t)}>{t}</Pill>
                                                                                )}
                                                                        </For>
                                                                </div>
                                                                <div class="flex items-center gap-2">
                                                                        <span class="text-[12px] text-muted-foreground">Sort</span>
                                                                        {/* PORT-NOTE: Svelte's bind:value on a <select> → value + onChange
                                                                                        (change is the canonical select event); the cast mirrors the
                                                                                        guarded localStorage restore above. */}
                                                                        <select
                                                                                value={sort()}
                                                                                onChange={(e) => setSort(e.currentTarget.value as SortKey)}
                                                                                aria-label="Sort tests"
                                                                                class="h-8 rounded-xl bg-white/5 border border-border px-2 text-xs text-foreground outline-none transition-colors focus:border-white/25 cursor-pointer [&>option]:bg-neutral-900"
                                                                        >
                                                                                <For each={SORTS}>
                                                                                        {([v, l]) => <option value={v}>{l}</option>}
                                                                                </For>
                                                                        </select>
                                                                </div>
                                                        </div>

                                                        <div class="flex items-center gap-3 flex-wrap">
                                                                <SearchInput value={query()} onInput={setQuery} placeholder="Search tests or subjects…" class="w-full sm:w-64" />
                                                                <div class="flex items-center gap-1.5">
                                                                        <span class="flex items-center gap-1.5 text-[12px] text-muted-foreground"><Target class="size-3" /> Difficulty</span>
                                                                        <For each={DIFFS}>
                                                                                {(d) => <Pill active={diff() === d} onclick={() => setDiff(d)}>{d}</Pill>}
                                                                        </For>
                                                                </div>
                                                                <span class="ml-auto text-[12px] text-muted-foreground tabular">{testList().length} test{testList().length === 1 ? '' : 's'}</span>
                                                        </div>

                                                        <div class="flex-1 overflow-y-auto scroll-area pr-1">
                                                                <Show
                                                                        when={!app.contentHydrated && app.tests.length === 0}
                                                                        fallback={
                                                                                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                                                                                        <For each={testList()}>
                                                                                                {(t, i) => {
                                                                                                        // Catalog rows are immutable — a one-time snapshot per row
                                                                                                        // (untrack marks intent for STRICT_READ_UNTRACKED).
                                                                                                        const due = untrack(() => t.deadlineHours)
                                                                                                        const urgent = due !== null && due <= 24
                                                                                                        const attempted = () => attemptedNames().has(t.name)
                                                                                                        return (
                                                                                                                <GlassCard
                                                                                                                        class={cn(
                                                                                                                                'p-4 flex flex-col gap-3 hover:bg-white/[0.04] transition-colors card-hover',
                                                                                                                                !app.reduceMotion && 'animate-[fadeUp_0.35s_ease_both]'
                                                                                                                        )}
                                                                                                                        style={app.reduceMotion ? undefined : `animation-delay: ${Math.min(i(), 11) * 35}ms`}
                                                                                                                >
                                                                                                                        <div class="flex items-start justify-between gap-2">
                                                                                                                                <span class="relative grid place-items-center size-10 rounded-xl bg-primary/15 text-primary shrink-0">
                                                                                                                                        <FileText class="size-5" />
                                                                                                                                        <Show when={attempted()}>
                                                                                                                                                <span class="absolute -top-1 -right-1 grid place-items-center size-4 rounded-full bg-primary text-primary-foreground" title="Already attempted">
                                                                                                                                                        <Check class="size-2.5" />
                                                                                                                                                </span>
                                                                                                                                        </Show>
                                                                                                                                </span>
                                                                                                                                {/* PORT-NOTE: due/urgent are static per row (catalog rows are
                                                                                                                                                immutable), so the {#if} maps to a plain ternary — it
                                                                                                                                                re-evaluates exactly when the row is re-created. */}
                                                                                                                                {due !== null ? (
                                                                                                                                        <span class={cn(
                                                                                                                                                'flex items-center gap-1 rounded-full px-2 py-1 text-[12px] font-medium',
                                                                                                                                                urgent ? 'bg-white text-black font-semibold' : 'bg-white/5 text-muted-foreground'
                                                                                                                                        )}>
                                                                                                                                                <Clock class="size-3" /> {due <= 24 ? `${due}h left` : `${Math.round(due / 24)}d left`}
                                                                                                                                        </span>
                                                                                                                                ) : (
                                                                                                                                        <span class="rounded-full px-2 py-1 text-[12px] bg-white/5 text-muted-foreground">No deadline</span>
                                                                                                                                )}
                                                                                                                        </div>
                                                                                                                        <div>
                                                                                                                                <p class="text-sm font-medium leading-snug line-clamp-2">{t.name}</p>
                                                                                                                                <p class="text-[12px] text-muted-foreground mt-1">{t.type}</p>
                                                                                                                        </div>
                                                                                                                        <div class="flex items-center gap-3 text-[12px] text-muted-foreground">
                                                                                                                                <span class="flex items-center gap-1"><Grid3x3 class="size-3" /> {t.questionCount} Q</span>
                                                                                                                                <span class="flex items-center gap-1"><Timer class="size-3" /> {t.durationMin}m</span>
                                                                                                                                {/* Monochrome difficulty ladder: Hard = solid white,
                                                                                                                                                Moderate = white/15, Easy = white/5 */}
                                                                                                                                <span class={cn(
                                                                                                                                        'ml-auto rounded-full px-2 py-0.5',
                                                                                                                                        t.difficulty === 'Hard' ? 'bg-white text-black font-semibold' :
                                                                                                                                        t.difficulty === 'Moderate' ? 'bg-white/15 text-white' : 'bg-white/5 text-white/60'
                                                                                                                                )}>{t.difficulty}</span>
                                                                                                                        </div>
                                                                                                                        <button
                                                                                                                                onClick={() => startAttempt(t)}
                                                                                                                                class="mt-1 flex items-center justify-center gap-1.5 rounded-lg bg-primary text-primary-foreground py-2 text-[13px] font-semibold hover:opacity-90 transition-opacity"
                                                                                                                        >
                                                                                                                                Start Test <ChevronRight class="size-4" />
                                                                                                                        </button>
                                                                                                                </GlassCard>
                                                                                                        )
                                                                                                }}
                                                                                        </For>
                                                                                        <Show when={testList().length === 0}>
                                                                                                <div class="md:col-span-2 xl:col-span-3 py-6">
                                                                                                        <EmptyState
                                                                                                                title="No tests match"
                                                                                                                hint={query().trim() ? `Nothing named “${query().trim()}” with these filters — try clearing the search or difficulty.` : 'Try a different type or difficulty.'}
                                                                                                                icon={<FileText class="size-6" />}
                                                                                                        />
                                                                                                </div>
                                                                                        </Show>
                                                                                </div>
                                                                        }
                                                                >
                                                                        {/* Pre-hydration: app.tests is still [] — never flash "No tests
                                                                                        match" (brief §7.16). Offline-with-cache renders below instead. */}
                                                                        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3" role="status" aria-live="polite" aria-busy="true">
                                                                                <span class="sr-only">Loading the test catalog…</span>
                                                                                <For each={[0, 1, 2, 3, 4, 5]}>
                                                                                        {() => (
                                                                                                <div class="rounded-2xl border border-border bg-white/[0.03] p-4 animate-pulse" aria-hidden="true">
                                                                                                        <div class="flex items-start justify-between">
                                                                                                                <div class="size-10 rounded-xl bg-white/10"></div>
                                                                                                                <div class="h-6 w-16 rounded-full bg-white/5"></div>
                                                                                                        </div>
                                                                                                        <div class="mt-4 space-y-2">
                                                                                                                <div class="h-3.5 w-4/5 rounded bg-white/10"></div>
                                                                                                                <div class="h-3 w-1/3 rounded bg-white/5"></div>
                                                                                                        </div>
                                                                                                        <div class="mt-4 h-9 rounded-xl bg-white/5"></div>
                                                                                                </div>
                                                                                        )}
                                                                                </For>
                                                                        </div>
                                                                </Show>
                                                        </div>
                                                </div>
                                        </Match>
                                        <Match when={view() === 'attempt' && activeTest()} keyed>
                                                {(t) => (
                                                        <AttemptView
                                                                test={t}
                                                                questions={questions()}
                                                                idx={idx()}
                                                                answers={answers()}
                                                                marked={marked()}
                                                                visited={visited()}
                                                                secondsLeft={secondsLeft()}
                                                                saved={saved()}
                                                                palette={palette()}
                                                                totalSeconds={t.durationMin * 60}
                                                                answeredCount={answeredCount()}
                                                                timeExpired={secondsLeft() <= 0}
                                                                onExit={requestExit}
                                                                onTogglePalette={() => setPalette((p) => !p)}
                                                                onGo={go}
                                                                onAnswer={answer}
                                                                onClear={clearAnswer}
                                                                onMark={toggleMark}
                                                                onRequestSubmit={requestSubmit}
                                                                onRetry={retryFetch}
                                                        />
                                                )}
                                        </Match>
                                        <Match when={view() === 'results' && lastResult()} keyed>
                                                {(result) => (
                                                        <ResultsView
                                                                result={result}
                                                                onAnalysis={() => { setAnalysisRow(null); setView('analysis') }}
                                                                onBack={() => setView('available')}
                                                        />
                                                )}
                                        </Match>
                                        <Match when={view() === 'history'}>
                                                <div class="h-full flex flex-col gap-4">
                                                        <div class="flex items-center gap-3">
                                                                <button onClick={() => setView('available')} class="grid place-items-center size-9 rounded-full bg-white/5 border border-border hover:bg-white/10" aria-label="Back">
                                                                        <ArrowLeft class="size-4" />
                                                                </button>
                                                                <p class="text-sm text-muted-foreground">{app.history.length} attempts recorded</p>
                                                        </div>

                                                        <Show
                                                                when={app.history.length === 0}
                                                                fallback={
                                                                        <GlassCard class="flex-1 overflow-hidden flex flex-col">
                                                                                <div class="grid grid-cols-12 gap-3 px-4 py-3 border-b border-border text-[12px] uppercase tracking-wider text-muted-foreground">
                                                                                        <span class="col-span-5">Test</span>
                                                                                        <span class="col-span-2">Score</span>
                                                                                        <span class="col-span-2">Time</span>
                                                                                        <span class="col-span-2">Trend</span>
                                                                                        <span class="col-span-1"></span>
                                                                                </div>
                                                                                <div class="flex-1 overflow-y-auto scroll-area">
                                                                                        <For each={app.history}>
                                                                                                {(h) => {
                                                                                                        const hpct = () => (h.score / h.total) * 100
                                                                                                        return (
                                                                                                                <button
                                                                                                                        onClick={() => { setAnalysisRow(h); setView('analysis') }}
                                                                                                                        class="w-full grid grid-cols-12 gap-3 px-4 py-3 border-b border-border/50 hover:bg-white/[0.04] text-left items-center"
                                                                                                                >
                                                                                                                        <div class="col-span-5 min-w-0">
                                                                                                                                <p class="text-sm font-medium truncate">{h.name}</p>
                                                                                                                                <p class="text-[12px] text-muted-foreground">{h.type} · {h.daysAgo === 0 ? 'Today' : `${h.daysAgo}d ago`}</p>
                                                                                                                        </div>
                                                                                                                        <div class="col-span-2">
                                                                                                                                <span class={cn('text-sm font-medium tabular', hpct() >= 60 ? 'text-white' : hpct() >= 35 ? 'text-white/70' : 'text-white/45')}>
                                                                                                                                        {h.score}
                                                                                                                                </span>
                                                                                                                                <span class="text-[12px] text-muted-foreground">/{h.total}</span>
                                                                                                                        </div>
                                                                                                                        <span class="col-span-2 text-sm tabular text-muted-foreground">{h.timeTaken}m</span>
                                                                                                                        <div class="col-span-2">
                                                                                                                                <Show
                                                                                                                                        when={h.trend === 0}
                                                                                                                                        fallback={
                                                                                                                                                <Show
                                                                                                                                                        when={h.trend > 0}
                                                                                                                                                        fallback={
                                                                                                                                                                <span class="flex items-center gap-1 text-[12px] text-white/50"><TrendingDown class="size-3" /> {h.trend}</span>
                                                                                                                                                        }
                                                                                                                                                >
                                                                                                                                                        <span class="flex items-center gap-1 text-[12px] text-white"><TrendingUp class="size-3" /> +{h.trend}</span>
                                                                                                                                                </Show>
                                                                                                                                        }
                                                                                                                                >
                                                                                                                                        <span class="text-[12px] text-muted-foreground">—</span>
                                                                                                                                </Show>
                                                                                                                        </div>
                                                                                                                        <ChevronRight class="col-span-1 size-4 text-muted-foreground justify-self-end" />
                                                                                                                </button>
                                                                                                        )
                                                                                                }}
                                                                                        </For>
                                                                                </div>
                                                                        </GlassCard>
                                                                }
                                                        >
                                                                <GlassCard class="flex-1 p-4">
                                                                        {/* Brief open question: legacy only showed "0 attempts recorded";
                                                                                        an honest empty state beats a bare counter. */}
                                                                        <EmptyState title="No attempts yet" hint="Your finished tests land here — start one from the catalog." icon={<History class="size-6" />} />
                                                                </GlassCard>
                                                        </Show>
                                                </div>
                                        </Match>
                                        <Match when={view() === 'analysis'}>
                                                <AnalysisView
                                                        result={lastResult()}
                                                        row={analysisRow()}
                                                        onBack={() => setView(lastResult() ? 'results' : 'history')}
                                                />
                                        </Match>
                                </Switch>
                        </div>

                        {/* Submit confirm — contract-mandated (legacy wired Submit straight through);
                                        grading is final, so it asks first. Skipped entirely on timer auto-submit. */}
                        <Show when={confirmSubmit()}>
                                {/* svelte-ignore a11y_click_events_have_key_events */}
                                <div
                                        class="fixed inset-0 z-[100] grid place-items-center bg-black/60 backdrop-blur-sm p-4"
                                        onClick={() => setConfirmSubmit(false)}
                                        role="dialog"
                                        aria-modal="true"
                                        aria-label="Submit test confirmation"
                                        tabindex="-1"
                                >
                                        <div
                                                class="w-[min(420px,92vw)] glass-strong rounded-2xl elev-3 p-5"
                                                onClick={(e) => e.stopPropagation()}
                                                role="presentation"
                                        >
                                                <div class="flex items-start gap-3">
                                                        <span class="grid place-items-center size-10 rounded-xl bg-white/5 border border-border text-muted-foreground shrink-0">
                                                                <Send class="size-4" />
                                                        </span>
                                                        <div class="min-w-0">
                                                                <p class="text-sm font-medium">Submit “{activeTest()?.name}”?</p>
                                                                <p class="text-xs text-muted-foreground mt-1 leading-relaxed">
                                                                        {answeredCount()} of {questions()?.length ?? 0} answered · {Math.max(0, (questions()?.length ?? 0) - answeredCount())} will be scored as skipped. Grading is final — +4 per correct, −1 per wrong.
                                                                </p>
                                                        </div>
                                                </div>
                                                <div class="flex justify-end gap-2 mt-5">
                                                        <button
                                                                ref={(el) => (dialogActionRef = el)}
                                                                onClick={() => setConfirmSubmit(false)}
                                                                class="rounded-full px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground bg-white/5 border border-border transition-colors"
                                                        >
                                                                Keep working
                                                        </button>
                                                        <button
                                                                onClick={handleSubmit}
                                                                class="rounded-full px-4 py-2 text-xs font-medium bg-white text-black hover:opacity-90 transition-opacity"
                                                        >
                                                                Submit test
                                                        </button>
                                                </div>
                                        </div>
                                </div>
                        </Show>

                        {/* Exit confirm — an in-progress attempt is discarded on exit (no resume in
                                        legacy or here); only appears when something was answered or marked. */}
                        <Show when={confirmExit()}>
                                {/* svelte-ignore a11y_click_events_have_key_events */}
                                <div
                                        class="fixed inset-0 z-[100] grid place-items-center bg-black/60 backdrop-blur-sm p-4"
                                        onClick={() => setConfirmExit(false)}
                                        role="dialog"
                                        aria-modal="true"
                                        aria-label="Leave test confirmation"
                                        tabindex="-1"
                                >
                                        <div
                                                class="w-[min(420px,92vw)] glass-strong rounded-2xl elev-3 p-5"
                                                onClick={(e) => e.stopPropagation()}
                                                role="presentation"
                                        >
                                                <div class="flex items-start gap-3">
                                                        <span class="grid place-items-center size-10 rounded-xl bg-white/5 border border-border text-muted-foreground shrink-0">
                                                                <ArrowLeft class="size-4" />
                                                        </span>
                                                        <div class="min-w-0">
                                                                <p class="text-sm font-medium">Leave this test?</p>
                                                                <p class="text-xs text-muted-foreground mt-1 leading-relaxed">Your answers, marks and the countdown will be lost — this attempt is not recorded anywhere.</p>
                                                        </div>
                                                </div>
                                                <div class="flex justify-end gap-2 mt-5">
                                                        <button
                                                                ref={(el) => (dialogActionRef = el)}
                                                                onClick={() => setConfirmExit(false)}
                                                                class="rounded-full px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground bg-white/5 border border-border transition-colors"
                                                        >
                                                                Stay
                                                        </button>
                                                        <button
                                                                onClick={() => setView('available')}
                                                                class="rounded-full px-4 py-2 text-xs font-medium bg-white text-black hover:opacity-90 transition-opacity"
                                                        >
                                                                Leave test
                                                        </button>
                                                </div>
                                        </div>
                                </div>
                        </Show>
                </>
        )
}
