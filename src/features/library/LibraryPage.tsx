// ============================================================================
// /learning (legacy /library) — one integrated learning page: the three-pane
// library browser, live classroom and the integrated lecture detail (player,
// prev/next, bookmarks, per-lecture notes).
// ============================================================================
// KEPT FROM LEGACY (must-not-lose): three-pane lecture browser (subjects →
// chapters → lecture cards with progress), global lecture finder (flat
// all-subjects results with subject chip + chapter context), the live
// classroom (inline stage + live chat + upcoming sessions with local
// reminders), libraryView toggle reactive to notification deep-links,
// theater hand-off via openTheater (the page NEVER renders a video player).
//
// REBUILD DECISIONS (all from the brief, not invented):
// - Search RESETS when switching sub-views (CONTRACT edge case; legacy kept
//   the query alive but hidden).
// - Attended tracking (OQ3): any direct interaction with the live stage
//   calls setLiveAttended(true) (persisted by the store) and the stage meta
//   shows an "Attended" chip afterwards.
// - Like button (T9): wired as a local ephemeral toggle — same family as
//   the legacy local reminders (no persistence, no fake counters).
// - Chat composer capped at 300 chars (the brief flags legacy's missing cap).
// - Upcoming list gets an empty hint when nothing is scheduled (T8).
// - Loading (S1): pre-hydration with empty catalog arrays renders skeleton
//   panes — never the empty states (they would flash); offline-cache (S2)
//   renders the full UI from the persisted arrays regardless of
//   contentHydrated.
//
// UPGRADES (beyond the faithful port, all in the monochrome system):
// - U1 "Continue watching" row: in-progress lectures (completed latched by
//   the store at ≥0.98 are excluded) surface above the grid with
//   resume-percentage bars; one click resumes in the global VideoLayer.
// - U2 Hover resume affordance: lecture cards reveal a bottom-gradient
//   caption ("Resume · 35%" / "Play lecture") on hover/focus.
// - U3 Staggered fadeUp entrances on card grids (global fadeUp keyframes;
//   motion-reduced collapses it app-wide).
// - U4 Keyboard focus rings (focus-visible) on every interactive element,
//   aria-pressed on all selection pills/rows, chat log as role="log" +
//   aria-live, dynamic reminder-bell labels.
// ============================================================================
import { For, Show, createEffect, createMemo, createSignal, untrack } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { toast } from '@/lib/toast'
import {
        Atom, FlaskConical, Sigma, Dna, Cpu, BookOpen, Play, Pause, Check,
        ChevronRight, Clock, CircleDot, Filter, GraduationCap, History,
        Radio, Users, Heart, Send, MessageSquare, Bell, BellRing, ArrowLeft,
} from '@/components/icons'
import { GlassCard, Pill, ProgressRing, EmptyState, Avatar, SearchInput } from '@/components/ui'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { fmtDuration, type SubjectId, type Subject, type Video } from '@/data/content/content-types'
import type { IconComponent } from '@/lib/icon-type'
import { cn } from '@/lib/utils'
import type { LearningChapter, LearningCourse, LearningLecture } from '@/api/contracts/entities'
import { Key } from '@/lib/solid/key'
import { LectureDetail } from '@/features/learning'
import Notes from '@/pages/notes'
import DoubtsPage from '@/pages/doubts'
import { goto } from '@/lib/navigation'
import {
        clearLecture,
        ensureCatalog,
        learning,
        providerById,
        selectLecture,
} from '@/services/learning'
import type { ProviderCatalog } from '@/services/learning'

const ICONS: Record<string, IconComponent> = { Atom, FlaskConical, Sigma, Dna, Cpu, BookOpen }

// Live chat seeds (moved from the old Live page — Task 19 merged the Live
// subsystem into the Library; the stream now opens as a view of this page).
const CHAT_SEED = [
        { user: 'Aarav S.', msg: 'Sir please explain torque again', mine: false },
        { user: 'Diya M.', msg: 'This is so clear now thank you!', mine: false },
        { user: 'Rohan K.', msg: 'What about angular momentum conservation?', mine: false },
        { user: 'Saanvi P.', msg: 'PYQ 2023 had this exact concept', mine: false },
        { user: 'Ishaan R.', msg: 'Can you share these notes?', mine: false },
]
const AUTO_MSGS = [
        { user: 'Kabir V.', msg: 'Got it, makes sense now' },
        { user: 'Tara N.', msg: 'Please solve one more example' },
        { user: 'Myra J.', msg: 'Best explanation ever' },
        { user: 'Arjun D.', msg: 'Doubt cleared, thanks NV sir!' },
        { user: 'Neha B.', msg: 'Is this part of the exam syllabus?' },
]

const CHAT_MAX = 300 // composer cap (legacy shipped uncapped)

// Subject accent for live-session chips, in the same color-mix language the
// Subjects pane uses. LiveSession.subject is a DISPLAY STRING, not a
// SubjectId — the subjects[0] fallback degrades colors, never crashes.
const accentOf = (subjects: Subject[], name: string): Subject => subjects.find((s) => s.name === name) ?? subjects[0]!

const FILTERS = [
        ['all', 'All'],
        ['inprogress', 'In Progress'],
        ['completed', 'Completed'],
        ['notstarted', 'Not Started'],
] as const

// Shared focus-visible language for keyboard users (U4).
const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40'

const skeletonRows = Array.from({ length: 6 }, (_, i) => i)
const EMPTY_CATALOG: ProviderCatalog = { courses: [], chapters: {}, lectures: {} }

export default function LibraryPage(): JSX.Element {
        // The merged page has two views: the beloved three-pane lecture browser,
        // and the live classroom dressed in the same card language. Deep jumps
        // (Join buttons, live notifications) set the view through the store — this
        // derived keeps the page reactive to them (setTab('library') → remount →
        // setLibraryView('live') lands the fresh mount straight in the live view).
        const live = () => false
        const notesView = createMemo(() => app.libraryView === 'notes')
        const doubtsView = createMemo(() => app.libraryView === 'doubts')

        // The local learning catalog powers the integrated lecture detail
        // (player, prev/next, notes, bookmarks). The browser panes read the live
        // store arrays directly.
        const catalogData = createMemo<ProviderCatalog>(() => learning.catalogs['delta-local'] ?? EMPTY_CATALOG)
        const lectureProvider = providerById('delta-local')?.descriptor ?? null

        // S1 vs S2 gate: skeleton ONLY while the catalog is neither hydrated nor
        // cached (all arrays empty). A persisted offline catalog renders fully.
        const catalogLoading = createMemo(
                () => !app.contentHydrated && app.videos.length === 0 && app.chapters.length === 0 && app.subjects.length === 0
        )

        // Catalog content hydrates from the in-app DB via the store (Task 27)
        const [subject, setSubject] = createSignal<SubjectId>(untrack(() => app.subjects[0]?.id ?? 'physics'))
        const [chapterId, setChapterId] = createSignal(untrack(() => app.chapters[0]?.id ?? 'physics-c1'))

        createEffect(
                () => ({ subs: app.subjects, chs: app.chapters }),
                ({ subs, chs }) => {
                        const curSub = untrack(() => subject())
                        const curCh = untrack(() => chapterId())
                        if (subs.length > 0 && !subs.some((s) => s.id === curSub)) {
                                const nextSub = subs[0]!.id
                                setSubject(nextSub)
                                const firstCh = chs.find((c) => c.subjectId === nextSub)
                                if (firstCh) setChapterId(firstCh.id)
                        } else if (chs.length > 0 && !chs.some((c) => c.id === curCh && c.subjectId === curSub)) {
                                const firstCh = chs.find((c) => c.subjectId === curSub)
                                if (firstCh) setChapterId(firstCh.id)
                        }
                },
        )
        const [filter, setFilter] = createSignal<'all' | 'inprogress' | 'completed' | 'notstarted'>('all')
        // Global lecture finder (Task 42): a non-empty query swaps the lecture
        // pane from the chapter drill-down to a flat, all-subjects result grid.
        const [query, setQuery] = createSignal('')
        const searching = createMemo(() => !live() && query().trim().length > 0)

        // Raw-field snapshots (NOT store proxies) — row callbacks must never touch
        // proxy objects, or the map node re-registers their reads every pass.
        const chapterById = createMemo(() => new Map(app.chapters.map((c) => [c.id, { number: c.number, title: c.title }] as const)))
        const subjectById = createMemo(() => new Map(app.subjects.map((s) => [s.id, { name: s.name, color: s.color }] as const)))

        // PORT-PERF (Solid 2.0-rc): row callbacks (For children) run untracked and
        // their cross-node store reads (app.videos / app.videoProgress lookups) get
        // routed through the map node — re-registered on every pass, which feeds an
        // infinite post-settle retry cascade (the /library tab wedge). The original
        // Svelte each-blocks DID re-run on these deps, so precomputing the same
        // numbers here in tracked memos restores Svelte-parity reactivity AND takes
        // the store reads out of the row callbacks. Children below read only raw
        // item fields + these plain Maps + local signals.
        // Subject palette per id — powers the colored lecture thumbnails.
        const subjectColorMap = createMemo(() => {
                const m = new Map<string, string>()
                for (const s of app.subjects) m.set(s.id, s.color)
                return m
        })
        function thumbStyle(v: Video) {
                return `--thumb-color: ${subjectColorMap().get(v.subjectId) ?? 'oklch(0.6 0.16 275)'}`
        }

        const subjectStats = createMemo(() => {
                const m = new Map<string, { icon: string; done: number; total: number }>()
                for (const s of app.subjects) {
                        const subVids = app.videos.filter((v) => v.subjectId === s.id)
                        const done = subVids.filter((v) => app.videoProgress[v.id]?.completed).length
                        m.set(s.id, { icon: s.icon, done, total: subVids.length })
                }
                return m
        })

        const chapterProgressMap = createMemo(() => {
                const m = new Map<string, number>()
                for (const c of app.chapters) {
                        const vids = app.videos.filter((v) => v.chapterId === c.id)
                        const done = vids.filter((v) => app.videoProgress[v.id]?.completed).length
                        m.set(c.id, vids.length ? done / vids.length : 0)
                }
                return m
        })

        const videoPctMap = createMemo(() => {
                const m = new Map<string, { pct: number; completed: boolean }>()
                for (const v of app.videos) {
                        const p = app.videoProgress[v.id]
                        m.set(v.id, { pct: p ? Math.round(p.fraction * 100) : 0, completed: !!p?.completed })
                }
                return m
        })

        const searchResults = createMemo(() => {
                const q = query().trim().toLowerCase()
                if (!q) return []
                return app.videos.filter((v) => {
                        const ch = createMemo(() => chapterById().get(v.chapterId))
                        const sub = createMemo(() => subjectById().get(v.subjectId))
                        return (
                                v.title.toLowerCase().includes(q) ||
                                v.instructor.toLowerCase().includes(q) ||
                                (sub()?.name.toLowerCase().includes(q) ?? false) ||
                                (ch()?.title.toLowerCase().includes(q) ?? false)
                        )
                })
        })

        // --- integrated lecture detail -----------------------------------------------
        const activeLecture = createMemo<LearningLecture | null>(() => {
                const data = catalogData()
                const id = learning.activeLectureId
                if (!data || !id) return null
                for (const list of Object.values(data.lectures)) {
                        const found = list.find((l) => l.id === id)
                        if (found) return found
                }
                return null
        })
        const detailCourse = createMemo<LearningCourse | null>(() => {
                const data = catalogData()
                const l = activeLecture()
                if (!data || !l) return null
                return data.courses.find((c) => c.id === l.courseId) ?? null
        })
        const detailChapter = createMemo<LearningChapter | null>(() => {
                const data = catalogData()
                const l = activeLecture()
                if (!data || !l) return null
                return (data.chapters[l.courseId] ?? []).find((ch) => ch.id === l.chapterId) ?? null
        })
        const lectureSequence = createMemo<LearningLecture[]>(() => {
                const data = catalogData()
                const course = detailCourse()
                if (!data || !course) return []
                const chs = [...(data.chapters[course.id] ?? [])].sort((a, b) => a.index - b.index)
                return chs.flatMap((ch) => [...(data.lectures[ch.id] ?? [])].sort((a, b) => a.index - b.index))
        })
        const seqIndex = createMemo(() => {
                const l = activeLecture()
                return l ? lectureSequence().findIndex((x) => x.id === l.id) : -1
        })
        const prevLecture = createMemo(() => (seqIndex() > 0 ? (lectureSequence()[seqIndex() - 1] ?? null) : null))
        const nextLecture = createMemo(() =>
                seqIndex() >= 0 && seqIndex() < lectureSequence().length - 1 ? (lectureSequence()[seqIndex() + 1] ?? null) : null
        )
        const subjectChapters = createMemo(() => app.chapters.filter((c) => c.subjectId === subject()))

        const chapterVideos = createMemo(() => {
                let list = app.videos.filter((v) => v.chapterId === chapterId())
                if (filter() !== 'all') {
                        list = list.filter((v) => {
                                const p = app.videoProgress[v.id]
                                if (filter() === 'completed') return p?.completed
                                if (filter() === 'inprogress') return p && !p.completed && p.fraction > 0
                                if (filter() === 'notstarted') return !p || p.fraction === 0
                                return true
                        })
                }
                return list
        })

        function chapterProgress(cid: string) {
                const vids = app.videos.filter((v) => v.chapterId === cid)
                const done = vids.filter((v) => app.videoProgress[v.id]?.completed).length
                return vids.length ? done / vids.length : 0
        }
        void chapterProgress // superseded by chapterProgressMap (row-callback store reads) — kept for reference

        // U1 — Continue watching: started-but-not-finished lectures across ALL
        // subjects (completed latches at ≥0.98 in the store, so finished videos
        // never reappear here). Closest-to-done first, capped to keep the rail tidy.
        const continueWatching = createMemo(() => {
                return app.videos
                        .filter((v) => {
                                const p = app.videoProgress[v.id]
                                return !!p && !p.completed && p.fraction > 0
                        })
                        .sort((a, b) => (app.videoProgress[b.id]?.fraction ?? 0) - (app.videoProgress[a.id]?.fraction ?? 0))
                        .slice(0, 8)
        })

        function pctOf(id: string) {
                return videoPctMap().get(id)?.pct ?? 0
        }

        const [playerOpen, setPlayerOpen] = createSignal(untrack(() => Boolean(learning.activeLectureId)))
        const showingPlayer = createMemo(() => Boolean(activeLecture()) && playerOpen() && !live())

        createEffect(
                () => learning.activeLectureId,
                (id) => {
                        setPlayerOpen(Boolean(id))
                },
        )

        // CONTRACT edge case: search resets when switching sub-views. Watching
        // the STORE view (not just the pill handlers) makes the reset
        // unconditional — it also covers notification deep-links that flip
        // libraryView directly while the page is mounted (legacy kept the
        // query alive but hidden — OQ4 resolved to reset).
        createEffect(
                () => app.libraryView,
                () => {
                        setQuery('')
                },
        )

        function setView(v: 'lectures' | 'notes' | 'doubts') {
                // reset itself lives in the effect above (single source of truth)
                app.setLibraryView(v)
                if (v === 'notes') goto('/notes')
                else if (v === 'doubts') goto('/doubts')
                else if (v === 'lectures') goto('/learning')
        }

        // --- live classroom state (kept here so toggling views never loses the
        // stream context; the tickers only run while the live view is open) ---
        const liveNow = createMemo(() => app.liveSessions.find((s) => s.isLive))
        const upcoming = createMemo(() => app.liveSessions.filter((s) => !s.isLive))
        // Accent color per upcoming session (raw string — row-callback safe).
        const upcomingAccent = createMemo(() => {
                const m = new Map<string, string>()
                for (const s of app.liveSessions) {
                        if (!s.isLive) m.set(s.id, accentOf(app.subjects, s.subject)?.color ?? '')
                }
                return m
        })
        const [playing, setPlaying] = createSignal(true)
        // Same seed the legacy useState initializer captured at mount (the store's
        // current value) — read from the vanilla store to keep it a one-shot init.
        const [viewers, setViewers] = createSignal(appStore.getState().liveSessions.find((s) => s.isLive)?.viewers ?? 0)
        createEffect(
                () => liveNow()?.viewers,
                (count) => {
                        if (count && untrack(() => viewers()) === 0) setViewers(count)
                },
        )
        const [reminders, setReminders] = createSignal<Record<string, boolean>>({})
        const [chat, setChat] = createSignal(CHAT_SEED.map((c) => ({ ...c })))
        const [chatInput, setChatInput] = createSignal('')
        const [chatRef, setChatRef] = createSignal<HTMLDivElement>()
        const [elapsed, setElapsed] = createSignal(2734) // seconds into stream
        const [liked, setLiked] = createSignal(false) // ephemeral Like (T9) — same family as reminders

        createEffect(
                () => live(),
                (isLive) => {
                        if (!isLive) return
                        const iv = setInterval(() => {
                                setViewers((v) => Math.max(500, v + Math.floor(Math.random() * 7) - 3))
                                setElapsed((e) => e + 2)
                                if (Math.random() > 0.55) {
                                        const msg = AUTO_MSGS[Math.floor(Math.random() * AUTO_MSGS.length)]!
                                        setChat((prev) => [...prev.slice(-40), { ...msg, mine: false }])
                                }
                        }, 2600)
                        return () => clearInterval(iv)
                },
        )

        createEffect(
                () => ({ live: live(), chatLen: chat().length, ref: chatRef() }),
                (v) => {
                        if (!v.live) return
                        // Dependency: log length — the scroll fires on every appended
                        // message (the legacy effect only re-ran on view flips).
                        if (v.chatLen >= 0) v.ref?.scrollTo({ top: v.ref?.scrollHeight, behavior: 'smooth' })
                },
        )

        function send() {
                if (!chatInput().trim()) return
                setChat((prev) => [...prev, { user: 'You', msg: chatInput().trim(), mine: true }])
                setChatInput('')
        }

        function toggleReminder(id: string, topic: string) {
                const wasOn = reminders()[id]
                setReminders((r) => ({ ...r, [id]: !r[id] }))
                // PORT-NOTE: svelte-sonner's toast.success maps to plain toast() —
                toast(wasOn ? 'Reminder removed' : 'Reminder set', { description: topic })
        }

        function toggleStagePlay() {
                setPlaying(!playing())
                // OQ3 decision: any direct interaction with the live stage marks the
                // session attended (app.liveAttended is persisted by the store).
                if (!app.liveAttended) appStore.getState().setLiveAttended(true)
        }

        const hh = createMemo(() => Math.floor(elapsed() / 3600))
        const mm = createMemo(() => Math.floor((elapsed() % 3600) / 60))
        const ss = createMemo(() => elapsed() % 60)
        const liveAccent = createMemo(() => (liveNow() ? accentOf(app.subjects, liveNow()!.subject) : app.subjects[0]!))

        // --- handlers for the integrated lecture detail -----------------------------
        function openLectureById(id: string) {
                setView('lectures')
                setPlayerOpen(true)
                if (learning.catalogs['delta-local']) {
                        selectLecture('delta-local', id)
                        return
                }
                // Catalog may still be loading on first paint — wait for it, then select.
                void ensureCatalog('delta-local')
                let tries = 0
                const retry = () => {
                        if (learning.catalogs['delta-local']) {
                                selectLecture('delta-local', id)
                        } else if (tries++ < 80) {
                                setTimeout(retry, 50)
                        }
                }
                retry()
        }

        function openLocalLecture(v: Video) {
                setSubject(v.subjectId)
                setChapterId(v.chapterId)
                openLectureById(v.id)
        }

        function handleLectureNavigate(l: LearningLecture) {
                const v = app.videos.find((x) => x.id === l.id)
                if (v) {
                        setSubject(v.subjectId)
                        setChapterId(v.chapterId)
                }
                setView('lectures')
                setPlayerOpen(true)
                selectLecture('delta-local', l.id)
        }

        return (
                <>
                        
                        <Show
                                when={!catalogLoading()}
                                fallback={
                                        <>
                                                {/* S1 — pre-hydration skeleton: pulse placeholders in the three panes,
                                                    never the empty states (they would flash before the catalog hydrates). */}
                                                <div class="flex flex-col lg:flex-row lg:h-full gap-4" role="status" aria-busy="true">
                                                        <span class="sr-only">Loading library…</span>
                                                        <GlassCard class="lg:w-[200px] shrink-0 p-3 flex flex-col gap-2 max-lg:flex-row max-lg:items-center max-lg:overflow-x-auto max-lg:scroll-none">
                                                                <p class="px-2 pt-1 pb-2 text-[12px] uppercase tracking-wider text-muted-foreground shrink-0">Subjects</p>
                                                                <For each={skeletonRows}>
                                                                        {() => <div class="h-11 w-full max-lg:w-32 shrink-0 rounded-xl bg-white/5 animate-pulse"></div>}
                                                                </For>
                                                        </GlassCard>
                                                        <GlassCard class="lg:w-[280px] shrink-0 p-3 flex flex-col gap-2 max-lg:h-[220px]">
                                                                <p class="px-2 pt-1 pb-1 text-[12px] uppercase tracking-wider text-muted-foreground">Chapters</p>
                                                                <div class="flex flex-col gap-2 max-lg:flex-row max-lg:overflow-x-auto max-lg:scroll-none">
                                                                        <For each={skeletonRows}>
                                                                                {() => <div class="h-14 w-full max-lg:w-[230px] shrink-0 rounded-xl bg-white/5 animate-pulse"></div>}
                                                                        </For>
                                                                </div>
                                                        </GlassCard>
                                                        <GlassCard class="flex-1 min-w-0 p-4">
                                                                <div class="h-9 w-full sm:w-56 rounded-xl bg-white/5 animate-pulse mb-4"></div>
                                                                <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                                                        <For each={Array.from({ length: 4 }, (_, i) => i)}>
                                                                                {() => (
                                                                                        <div class="rounded-xl border border-border overflow-hidden">
                                                                                                <div class="aspect-video bg-white/5 animate-pulse"></div>
                                                                                                <div class="p-3 space-y-2">
                                                                                                        <div class="h-3.5 w-3/4 rounded bg-white/5 animate-pulse"></div>
                                                                                                        <div class="h-3 w-1/3 rounded bg-white/5 animate-pulse"></div>
                                                                                                </div>
                                                                                        </div>
                                                                                )}
                                                                        </For>
                                                                </div>
                                                        </GlassCard>
                                                </div>
                                        </>
                                }
                        >
                                {/* Desktop: three side-by-side panes inside a fixed-height row. Small
                                    screens: the panes stack and the page scrolls — subjects and chapters
                                    become horizontal chip scrollers so nothing overflows a 390px phone. */}
                                <div class="flex flex-col lg:flex-row lg:h-full gap-4">
                                        {/* Column 1: Subjects */}
                                        <Show when={!notesView() && !doubtsView()}>
                                        <GlassCard class="lg:w-[200px] shrink-0 p-3 flex flex-col gap-1.5 lg:overflow-y-auto lg:scroll-area max-lg:flex-row max-lg:items-center max-lg:overflow-x-auto max-lg:scroll-none">
                                                <p class="px-2 pt-1 pb-2 text-[12px] uppercase tracking-wider text-muted-foreground shrink-0 max-lg:pb-1 max-lg:pl-1">Subjects</p>
                                                <For each={app.subjects}>
                                                        {(s) => {
                                                                // subject rows are static catalog entries — one-time snapshot
                                                                // (untrack marks intent for STRICT_READ_UNTRACKED).
                                                                const Icon = untrack(() => ICONS[s.icon] ?? BookOpen)
                                                                // Per-row reactive state: row callbacks run untracked in
                                                                // Solid 2.0-rc — per-row memos restore the Svelte each-
                                                                // block re-run semantics (active pill, live done counts).
                                                                const active = createMemo(() => s.id === subject())
                                                                const done = createMemo(() => subjectStats().get(s.id)?.done ?? 0)
                                                                const subVidsLen = createMemo(() => subjectStats().get(s.id)?.total ?? 0)
                                                                return (
                                                                        <button
                                                                                onClick={() => {
                                                                                        setSubject(s.id)
                                                                                        const first = app.chapters.find((c) => c.subjectId === s.id)
                                                                                        if (first) setChapterId(first.id)
                                                                                }}
                                                                                class={cn(
                                                                                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all group shrink-0',
                                                                                        focusRing,
                                                                                        active() ? 'bg-cream text-cream-foreground' : 'hover:bg-white/5 text-foreground'
                                                                                )}
                                                                                aria-pressed={active() ? 'true' : 'false'}
                                                                        >
                                                                                <span
                                                                                        class="grid place-items-center size-8 rounded-lg shrink-0"
                                                                                        style={active() ? 'background: rgba(0,0,0,0.08)' : `background: color-mix(in oklch, ${s.color} 18%, transparent)`}
                                                                                >
                                                                                        <Icon class="size-4" style={active() ? 'color: inherit' : `color: ${s.color}`} />
                                                                                </span>
                                                                                <span class="min-w-0 flex-1">
                                                                                        <span class="block text-sm font-medium truncate">{s.name}</span>
                                                                                        <span class={cn('block text-[12px]', active() ? 'text-cream-foreground/60' : 'text-muted-foreground')}>
                                                                                                {done()}/{subVidsLen()} done
                                                                                        </span>
                                                                                </span>
                                                                        </button>
                                                                )
                                                        }}
                                                </For>
                                        </GlassCard>
                                        </Show>

                                        {/* Column 2: Chapters — swapped for the Live Chat pane while the live
                                            classroom view is open (same pane frame, same label language). */}
                                        <Show when={!notesView() && !doubtsView()}>
                                        <Show
                                                when={live()}
                                                fallback={
                                                        <GlassCard class="lg:w-[280px] shrink-0 p-3 flex flex-col overflow-hidden max-lg:overflow-visible">
                                                                <div class="flex items-center justify-between px-2 pt-1 pb-2">
                                                                        <p class="text-[12px] uppercase tracking-wider text-muted-foreground">Chapters</p>
                                                                        <span class="text-[12px] text-muted-foreground">{subjectChapters().length}</span>
                                                                </div>
                                                                <div class="flex flex-col gap-1.5 lg:overflow-y-auto lg:scroll-area pr-1 max-lg:flex-row max-lg:gap-1.5 max-lg:overflow-x-auto max-lg:scroll-none max-lg:pr-0">
                                                                        <For each={subjectChapters()}>
                                                                                {(c) => {
                                                                                        // Per-row reactive state (see subjects note above).
                                                                                        const prog = createMemo(() => chapterProgressMap().get(c.id) ?? 0)
                                                                                        const active = createMemo(() => c.id === chapterId())
                                                                                        return (
                                                                                                <button
                                                                                                        onClick={() => {
                                                                                                                setChapterId(c.id)
                                                                                                        }}
                                                                                                        class={cn(
                                                                                                                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all shrink-0 max-lg:w-[230px]',
                                                                                                                focusRing,
                                                                                                                active() ? 'bg-white/10 border border-border' : 'hover:bg-white/5 border border-transparent'
                                                                                                        )}
                                                                                                        aria-pressed={active() ? 'true' : 'false'}
                                                                                                >
                                                                                                        <ProgressRing value={prog()} size={36} stroke={4} valueClass="text-primary">
                                                                                                                <span class="text-[12px] tabular text-muted-foreground">{Math.round(prog() * 100)}</span>
                                                                                                        </ProgressRing>
                                                                                                        <span class="min-w-0 flex-1">
                                                                                                                <span class="block text-sm font-medium truncate">
                                                                                                                        {c.number}. {c.title}
                                                                                                                </span>
                                                                                                                <span class="block text-[12px] text-muted-foreground flex items-center gap-1">
                                                                                                                        <Clock class="size-3" aria-hidden="true" /> {c.durationMin}m · {c.topicCount} topics
                                                                                                                </span>
                                                                                                        </span>
                                                                                                        <ChevronRight class="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                                                                                                </button>
                                                                                        )
                                                                                }}
                                                                        </For>
                                                                </div>
                                                        </GlassCard>
                                                }
                                        >
                                                <GlassCard class="lg:w-[280px] shrink-0 p-3 flex flex-col overflow-hidden">
                                                        <div class="flex items-center justify-between px-2 pt-1 pb-2">
                                                                <p class="text-[12px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                                                        <MessageSquare class="size-3" aria-hidden="true" /> Live Chat
                                                                </p>
                                                                <span class="text-[12px] text-muted-foreground flex items-center gap-1">
                                                                        <span class="size-1.5 rounded-full bg-white live-dot" aria-hidden="true"></span> {viewers().toLocaleString()} watching
                                                                </span>
                                                        </div>
                                                        <div
                                                                ref={setChatRef}
                                                                class="flex-1 min-h-0 overflow-y-auto scroll-area p-1 space-y-3 max-lg:h-[260px]"
                                                                role="log"
                                                                aria-live="polite"
                                                                aria-label="Live chat messages"
                                                        >
                                                                <For each={chat()}>
                                                                        {(c) => (
                                                                                <div class={cn('flex gap-2', c.mine && 'flex-row-reverse')}>
                                                                                        <Avatar name={c.user} size={28} />
                                                                                        <div class={cn('max-w-[78%]', c.mine && 'text-right')}>
                                                                                                <p class="text-[12px] text-muted-foreground">{c.user}</p>
                                                                                                <p class={cn('inline-block rounded-2xl px-3 py-1.5 text-xs mt-0.5', c.mine ? 'bg-primary text-primary-foreground' : 'bg-white/5')}>
                                                                                                        {c.msg}
                                                                                                </p>
                                                                                        </div>
                                                                                </div>
                                                                        )}
                                                                </For>
                                                        </div>
                                                        <div class="pt-2 border-t border-border flex items-center gap-2">
                                                                <input
                                                                        value={chatInput()}
                                                                        onInput={(e) => setChatInput(e.currentTarget.value)}
                                                                        onKeyDown={(e) => {
                                                                                if (e.key === 'Enter') send()
                                                                        }}
                                                                        placeholder="Type a message..."
                                                                        maxlength={CHAT_MAX}
                                                                        aria-label="Chat message"
                                                                        class="flex-1 min-w-0 rounded-full bg-white/5 border border-border px-3.5 py-2 text-sm outline-none focus:border-white/25 placeholder:text-muted-foreground"
                                                                />
                                                                <button
                                                                        onClick={send}
                                                                        class={cn('grid place-items-center size-9 rounded-full bg-cream text-cream-foreground hover:opacity-90 shrink-0', focusRing)}
                                                                        aria-label="Send"
                                                                >
                                                                        <Send class="size-4" aria-hidden="true" />
                                                                </button>
                                                        </div>
                                                </GlassCard>
                                        </Show>
                                        </Show>

                                        {/* Column 3: Lectures / Video Player / Live / Notes / Doubts */}
                                        <GlassCard class="flex-1 min-w-0 p-4 flex flex-col overflow-hidden max-lg:overflow-visible">
                                                {/* View toggle — Video Player stays hidden until a lecture is chosen. */}
                                                <div class="flex items-center gap-2 mb-3 flex-wrap">
                                                        <Pill
                                                                active={!notesView() && !doubtsView() && !showingPlayer()}
                                                                onclick={() => {
                                                                        setView('lectures')
                                                                        setPlayerOpen(false)
                                                                }}
                                                                aria-pressed={!notesView() && !doubtsView() && !showingPlayer() ? 'true' : 'false'}
                                                        >
                                                                Lectures
                                                        </Pill>
                                                        <Show when={Boolean(activeLecture())}>
                                                                <Pill
                                                                        active={showingPlayer()}
                                                                        onclick={() => {
                                                                                setView('lectures')
                                                                                setPlayerOpen(true)
                                                                        }}
                                                                        aria-pressed={showingPlayer() ? 'true' : 'false'}
                                                                >
                                                                        <span class="flex items-center gap-1.5">
                                                                                <Play class="size-3" aria-hidden="true" /> Video Player
                                                                        </span>
                                                                </Pill>
                                                        </Show>
                                                        <Pill
                                                                active={notesView()}
                                                                onclick={() => setView('notes')}
                                                                aria-pressed={notesView() ? 'true' : 'false'}
                                                        >
                                                                Notes
                                                        </Pill>
                                                        <Pill
                                                                active={doubtsView()}
                                                                onclick={() => setView('doubts')}
                                                                aria-pressed={doubtsView() ? 'true' : 'false'}
                                                        >
                                                                Doubts
                                                        </Pill>
                                                        <Show when={!live() && !notesView() && !doubtsView() && !showingPlayer()}>
                                                                <span class="w-px h-4 bg-border mx-1" aria-hidden="true"></span>
                                                                <Filter class="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                                                                <For each={FILTERS}>
                                                                        {([v, l]) => (
                                                                                <Pill active={filter() === v} onclick={() => { setFilter(v) }} aria-pressed={filter() === v ? 'true' : 'false'}>{l}</Pill>
                                                                        )}
                                                                </For>
                                                                <SearchInput value={query()} onInput={setQuery} placeholder="Search all lectures…" class="ml-auto w-full sm:w-56" />
                                                        </Show>
                                                        <Show when={showingPlayer() && detailCourse() && detailChapter()}>
                                                                <span class="ml-auto min-w-0 truncate text-[12px] uppercase tracking-wider text-muted-foreground">
                                                                        {detailCourse()?.title} · {detailChapter()?.title}
                                                                </span>
                                                        </Show>
                                                        <Show when={live()}>
                                                                <span class="w-px h-4 bg-border mx-1" aria-hidden="true"></span>
                                                                <button
                                                                        type="button"
                                                                        onClick={() => setView('lectures')}
                                                                        class={cn('flex items-center gap-1.5 rounded-full bg-white/5 border border-border px-3 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors', focusRing)}
                                                                >
                                                                        <ArrowLeft class="size-3.5" aria-hidden="true" /> Back to lectures
                                                                </button>
                                                                <Show when={liveNow()}>
                                                                        <span class="ml-auto text-[12px] text-muted-foreground flex items-center gap-1.5">
                                                                                <Users class="size-3" aria-hidden="true" /> {viewers().toLocaleString()} watching now
                                                                        </span>
                                                                </Show>
                                                        </Show>
                                                </div>

                                                <Show when={notesView()}>
                                                        <div class="flex-1 min-h-0 overflow-y-auto scroll-area">
                                                                <Notes />
                                                        </div>
                                                </Show>
                                                <Show when={doubtsView()}>
                                                        <div class="flex-1 min-h-0 overflow-y-auto scroll-area">
                                                                <DoubtsPage />
                                                        </div>
                                                </Show>
                                                <Show when={!notesView() && !doubtsView()}>
                                                <Show
                                                        when={showingPlayer() && activeLecture()}
                                                        fallback={
                                                <Show
                                                        when={live()}
                                                        fallback={
                                                                <div class="flex-1 lg:overflow-y-auto lg:scroll-area pr-1 max-lg:pr-0">
                                                                        <Show
                                                                                when={searching()}
                                                                                fallback={
                                                                                        <>
                                                                                                {/* Live classes integrated directly inside Lectures */}
                                                                                                <Show when={liveNow() || upcoming().length > 0}>
                                                                                                        <div class="mb-4">
                                                                                                                <div class="flex items-center gap-2 px-1 mb-2">
                                                                                                                        <Radio class="size-3.5 text-destructive" aria-hidden="true" />
                                                                                                                        <p class="text-[12px] uppercase tracking-wider text-muted-foreground">Live classes</p>
                                                                                                                        <Show when={liveNow()}>
                                                                                                                                <span class="flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-black">
                                                                                                                                        <span class="size-1.5 rounded-full bg-black animate-pulse" aria-hidden="true"></span> LIVE
                                                                                                                                </span>
                                                                                                                        </Show>
                                                                                                                </div>
                                                                                                                <div class="flex gap-2.5 overflow-x-auto scroll-area pb-1 -mx-1 px-1">
                                                                                                                        <Show when={liveNow()}>
                                                                                                                                <button
                                                                                                                                        type="button"
                                                                                                                                        onClick={() => {
                                                                                                                 if (!app.liveAttended) appStore.getState().setLiveAttended(true)
                                                                                                                 toast('Joined live stream', { description: `${liveNow()!.topic} · ${liveNow()!.instructor}` })
                                                                                                         }}
                                                                                                                                        class={cn(
                                                                                                                                                'group w-[360px] shrink-0 text-left rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] p-3 transition-all flex items-center gap-3',
                                                                                                                                                focusRing,
                                                                                                                                        )}
                                                                                                                                >
                                                                                                                                        <span
                                                                                                                                                class="grid place-items-center size-10 rounded-lg shrink-0"
                                                                                                                                                style={`background: color-mix(in oklch, ${liveAccent().color} 20%, transparent)`}
                                                                                                                                        >
                                                                                                                                                <Radio class="size-4.5" style={`color: ${liveAccent().color}`} aria-hidden="true" />
                                                                                                                                        </span>
                                                                                                                                        <span class="min-w-0 flex-1">
                                                                                                                                                <span class="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                                                                                                                                                        <span class="text-white font-semibold flex items-center gap-1 shrink-0">
                                                                                                                                                                <span class="size-1.5 rounded-full bg-destructive live-dot" aria-hidden="true"></span> Live now
                                                                                                                                                        </span>
                                                                                                                                                        <span aria-hidden="true">·</span>
                                                                                                                                                        <span class="tabular truncate">{viewers().toLocaleString()} watching</span>
                                                                                                                                                </span>
                                                                                                                                                <span class="block text-sm font-medium truncate mt-0.5">{liveNow()!.topic}</span>
                                                                                                                                                <span class="block text-[12px] text-muted-foreground truncate">{liveNow()!.subject} · {liveNow()!.instructor}</span>
                                                                                                                                        </span>
                                                                                                                                        <span class="shrink-0 rounded-full bg-cream text-cream-foreground px-3 py-1.5 text-xs font-medium group-hover:opacity-90">
                                                                                                                                                Join Live
                                                                                                                                        </span>
                                                                                                                                </button>
                                                                                                                        </Show>
                                                                                                                        <For each={upcoming()}>
                                                                                                                                {(s) => {
                                                                                                                                        const accentColor = createMemo(() => upcomingAccent().get(s.id) ?? '')
                                                                                                                                        const reminded = createMemo(() => !!reminders()[s.id])
                                                                                                                                        return (
                                                                                                                                                <div class="w-[270px] shrink-0 rounded-xl border border-border bg-white/[0.02] p-3 flex items-center gap-3">
                                                                                                                                                        <span
                                                                                                                                                                class="grid place-items-center size-10 rounded-lg shrink-0"
                                                                                                                                                                style={`background: color-mix(in oklch, ${accentColor()} 18%, transparent)`}
                                                                                                                                                        >
                                                                                                                                                                <Radio class="size-4" style={`color: ${accentColor()}`} aria-hidden="true" />
                                                                                                                                                        </span>
                                                                                                                                                        <div class="min-w-0 flex-1">
                                                                                                                                                                <p class="text-[11px] uppercase tracking-wider text-muted-foreground">
                                                                                                                                                                        Upcoming · in {s.startsInHours < 24 ? `${s.startsInHours}h` : `${Math.round(s.startsInHours / 24)}d`}
                                                                                                                                                                </p>
                                                                                                                                                                <p class="text-sm font-medium truncate mt-0.5">{s.topic}</p>
                                                                                                                                                                <p class="text-[12px] text-muted-foreground truncate">{s.subject} · {s.instructor}</p>
                                                                                                                                                        </div>
                                                                                                                                                        <button
                                                                                                                                                                type="button"
                                                                                                                                                                onClick={() => toggleReminder(s.id, s.topic)}
                                                                                                                                                                class={cn(
                                                                                                                                                                        'grid place-items-center size-9 rounded-full border shrink-0 transition-colors',
                                                                                                                                                                        focusRing,
                                                                                                                                                                        reminded() ? 'bg-primary/15 border-primary/30 text-primary' : 'bg-white/5 border-border text-muted-foreground hover:text-foreground',
                                                                                                                                                                )}
                                                                                                                                                                aria-label={reminded() ? `Remove reminder for ${s.topic}` : `Set reminder for ${s.topic}`}
                                                                                                                                                                aria-pressed={reminded() ? 'true' : 'false'}
                                                                                                                                                        >
                                                                                                                                                                <Show when={reminded()} fallback={<Bell class="size-4" aria-hidden="true" />}>
                                                                                                                                                                        <BellRing class="size-4" aria-hidden="true" />
                                                                                                                                                                </Show>
                                                                                                                                                        </button>
                                                                                                                                                </div>
                                                                                                                                        )
                                                                                                                                }}
                                                                                                                        </For>
                                                                                                                </div>
                                                                                                        </div>
                                                                                                </Show>

                                                                                                {/* U1 — Continue watching rail: started, not-yet-finished
                                                                                                    lectures across all subjects, closest to done first. */}
                                                                                                <Show when={continueWatching().length > 0}>
                                                                                                        <div class="mb-4">
                                                                                                                <div class="flex items-center gap-2 px-1 mb-2">
                                                                                                                        <History class="size-3.5 text-muted-foreground" aria-hidden="true" />
                                                                                                                        <p class="text-[12px] uppercase tracking-wider text-muted-foreground">Continue watching</p>
                                                                                                                        <span class="text-[12px] text-muted-foreground tabular">{continueWatching().length}</span>
                                                                                                                </div>
                                                                                                                <div class="flex gap-2.5 overflow-x-auto scroll-area pb-1 -mx-1 px-1">
                                                                                                                        <For each={continueWatching()}>
                                                                                                                                {(v, i) => {
                                                                                                                                        const pct = createMemo(() => pctOf(v.id))
                                                                                                                                        return (
                                                                                                                                                <button
                                                                                                                                                        onClick={() => openLocalLecture(v)}
                                                                                                                                                        class={cn('group w-[230px] shrink-0 text-left rounded-xl border border-border bg-white/[0.03] hover:bg-white/[0.06] transition-all overflow-hidden', focusRing, 'animate-[fadeUp_0.35s_ease_both]')}
                                                                                                                                                        style={`animation-delay: ${Math.min(i() * 40, 320)}ms`}
                                                                                                                                                        aria-label={`Resume ${v.title} at ${pct()}%`}
                                                                                                                                                >
                                                                                                                                                        <div class="thumb-surface relative aspect-video grid place-items-center overflow-hidden" style={thumbStyle(v)}>
                                                                                                                                                                <span class="grid place-items-center size-9 rounded-full bg-black/40 backdrop-blur-sm border border-white/20 group-hover:scale-110 transition-transform">
                                                                                                                                                                        <Play class="size-4 ml-0.5 fill-current" aria-hidden="true" />
                                                                                                                                                                </span>
                                                                                                                                                                <span class="absolute bottom-2 right-2 text-[12px] tabular bg-black/50 px-1.5 py-0.5 rounded">
                                                                                                                                                                        {fmtDuration(v.durationSec)}
                                                                                                                                                                </span>
                                                                                                                                                                <span class="absolute bottom-0 left-0 h-1 bg-primary" style={`width: ${pct()}%`}></span>
                                                                                                                                                        </div>
                                                                                                                                                        <div class="p-2.5">
                                                                                                                                                                <p class="text-xs font-medium truncate">{v.title}</p>
                                                                                                                                                                <p class="text-[12px] text-muted-foreground mt-1 flex items-center justify-between gap-2">
                                                                                                                                                                        <span class="truncate">{v.instructor}</span>
                                                                                                                                                                        <span class="text-primary tabular shrink-0">{pct()}%</span>
                                                                                                                                                                </p>
                                                                                                                                                        </div>
                                                                                                                                                </button>
                                                                                                                                        )
                                                                                                                                }}
                                                                                                                        </For>
                                                                                                                </div>
                                                                                                        </div>
                                                                                                </Show>

                                                                                                <Show
                                                                                                        when={chapterVideos().length === 0}
                                                                                                        fallback={
                                                                                                                <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                                                                                                        <For each={chapterVideos()}>
                                                                                                                                {(v, i) => {
                                                                                                                                        const info = createMemo(() => videoPctMap().get(v.id))
                                                                                                                                        const pct = createMemo(() => info()?.pct ?? 0)
                                                                                                                                        const completed = createMemo(() => info()?.completed ?? false)
                                                                                                                                        return (
                                                                                                                                                <button
                                                                                                                                                        onClick={() => openLocalLecture(v)}
                                                                                                                                                        class={cn('group text-left rounded-xl border border-border bg-white/[0.03] hover:bg-white/[0.06] transition-all overflow-hidden', focusRing, 'animate-[fadeUp_0.35s_ease_both]')}
                                                                                                                                                        style={`animation-delay: ${Math.min(i() * 35, 350)}ms`}
                                                                                                                                                        aria-label={`Play ${v.title}, ${fmtDuration(v.durationSec)}${completed() ? ', completed' : pct() > 0 ? `, ${pct()}% watched` : ''}`}
                                                                                                                                                >
                                                                                                                                                        <div class="thumb-surface relative aspect-video grid place-items-center overflow-hidden" style={thumbStyle(v)}>
                                                                                                                                                                <span class="grid place-items-center size-12 rounded-full bg-black/40 backdrop-blur-sm border border-white/20 group-hover:scale-110 transition-transform">
                                                                                                                                                                        <Play class="size-5 ml-0.5 fill-current" aria-hidden="true" />
                                                                                                                                                                </span>
                                                                                                                                                                <span class="absolute bottom-2 right-2 text-[12px] tabular bg-black/50 px-1.5 py-0.5 rounded">
                                                                                                                                                                        {fmtDuration(v.durationSec)}
                                                                                                                                                                </span>
                                                                                                                                                                <Show when={completed()}>
                                                                                                                                                                        <span class="absolute top-2 left-2 grid place-items-center size-6 rounded-full bg-primary text-primary-foreground">
                                                                                                                                                                                <Check class="size-3.5" aria-hidden="true" />
                                                                                                                                                                        </span>
                                                                                                                                                                </Show>
                                                                                                                                                                <Show when={pct() > 0}>
                                                                                                                                                                        <span class="absolute bottom-0 left-0 h-1 bg-primary" style={`width: ${pct()}%`}></span>
                                                                                                                                                                </Show>
                                                                                                                                                                <span
                                                                                                                                                                        class="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-2 pt-6 text-[12px] font-medium text-white opacity-0 translate-y-1.5 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                                                                                                                                                                        aria-hidden="true"
                                                                                                                                                                >
                                                                                                                                                                        <Play class="size-3 fill-current" aria-hidden="true" />
                                                                                                                                                                        {completed() ? 'Watch again' : pct() > 0 ? `Resume · ${pct()}%` : 'Play lecture'}
                                                                                                                                                                </span>
                                                                                                                                                        </div>
                                                                                                                                                        <div class="p-3">
                                                                                                                                                                <p class="text-sm font-medium line-clamp-2 leading-snug">{v.title}</p>
                                                                                                                                                                <p class="text-[12px] text-muted-foreground mt-1 flex items-center gap-1.5">
                                                                                                                                                                        <CircleDot class="size-3" aria-hidden="true" /> {v.instructor}
                                                                                                                                                                        {pct() > 0 && !completed() && <span class="ml-auto text-primary tabular">{pct()}% watched</span>}
                                                                                                                                                                </p>
                                                                                                                                                        </div>
                                                                                                                                                </button>
                                                                                                                                        )
                                                                                                                                }}
                                                                                                                        </For>
                                                                                                                </div>
                                                                                                        }
                                                                                                >
                                                                                                        <EmptyState title="No lectures match" hint="Try a different filter." icon={<GraduationCap class="size-6" aria-hidden="true" />} />
                                                                                                </Show>
                                                                                        </>
                                                                                }
                                                                        >
                                                                                {/* Global finder results — same card language as the
                                                                                    chapter browser, with a subject · chapter context line. */}
                                                                                <Show
                                                                                        when={searchResults().length === 0}
                                                                                        fallback={
                                                                                                <>
                                                                                                        <p class="text-[12px] text-muted-foreground mb-2 tabular">
                                                                                                                {searchResults().length} result{searchResults().length === 1 ? '' : 's'} across all chapters
                                                                                                        </p>
                                                                                                        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                                                                                                <For each={searchResults()}>
                                                                                                                        {(v, i) => {
                                                                                                                                const info = createMemo(() => videoPctMap().get(v.id))
                                                                                                                                const pct = createMemo(() => info()?.pct ?? 0)
                                                                                                                                const completed = createMemo(() => info()?.completed ?? false)
                                                                                                                                const ch = createMemo(() => chapterById().get(v.chapterId))
                                                                                                                                const sub = createMemo(() => subjectById().get(v.subjectId))
                                                                                                                                return (
                                                                                                                                        <button
                                                                                                                                                onClick={() => openLocalLecture(v)}
                                                                                                                                                class={cn('group text-left rounded-xl border border-border bg-white/[0.03] hover:bg-white/[0.06] transition-all overflow-hidden', focusRing, 'animate-[fadeUp_0.35s_ease_both]')}
                                                                                                                                                style={`animation-delay: ${Math.min(i() * 35, 350)}ms`}
                                                                                                                                                aria-label={`Play ${v.title}, ${fmtDuration(v.durationSec)}${completed() ? ', completed' : pct() > 0 ? `, ${pct()}% watched` : ''}`}
                                                                                                                                        >
                                                                                                                                                <div class="thumb-surface relative aspect-video grid place-items-center overflow-hidden" style={thumbStyle(v)}>
                                                                                                                                                        <span class="grid place-items-center size-12 rounded-full bg-black/40 backdrop-blur-sm border border-white/20 group-hover:scale-110 transition-transform">
                                                                                                                                                                <Play class="size-5 ml-0.5 fill-current" aria-hidden="true" />
                                                                                                                                                        </span>
                                                                                                                                                        <span class="absolute bottom-2 right-2 text-[12px] tabular bg-black/50 px-1.5 py-0.5 rounded">
                                                                                                                                                                {fmtDuration(v.durationSec)}
                                                                                                                                                        </span>
                                                                                                                                                        <Show when={completed()}>
                                                                                                                                                                <span class="absolute top-2 left-2 grid place-items-center size-6 rounded-full bg-primary text-primary-foreground">
                                                                                                                                                                        <Check class="size-3.5" aria-hidden="true" />
                                                                                                                                                                </span>
                                                                                                                                                        </Show>
                                                                                                                                                        <Show when={pct() > 0 && !completed()}>
                                                                                                                                                                <span class="absolute bottom-0 left-0 h-1 bg-primary" style={`width: ${pct()}%`}></span>
                                                                                                                                                        </Show>
                                                                                                                                                        <span
                                                                                                                                                                class="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-2 pt-6 text-[12px] font-medium text-white opacity-0 translate-y-1.5 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                                                                                                                                                                aria-hidden="true"
                                                                                                                                                        >
                                                                                                                                                                <Play class="size-3 fill-current" aria-hidden="true" />
                                                                                                                                                                {completed() ? 'Watch again' : pct() > 0 ? `Resume · ${pct()}%` : 'Play lecture'}
                                                                                                                                                        </span>
                                                                                                                                                </div>
                                                                                                                                                <div class="p-3">
                                                                                                                                                        <p class="text-sm font-medium line-clamp-2 leading-snug">{v.title}</p>
                                                                                                                                                        <p class="text-[12px] text-muted-foreground mt-1.5 flex items-center gap-1.5">
                                                                                                                                                                {sub() && (
                                                                                                                                                                        <span class="rounded-full px-1.5 py-0.5" style={`background: color-mix(in oklch, ${sub()?.color} 18%, transparent); color: ${sub()?.color}`}>{sub.name}</span>
                                                                                                                                                                )}
                                                                                                                                                                {ch() && <span class="truncate">Ch {ch()?.number} · {ch()?.title}</span>}
                                                                                                                                                        </p>
                                                                                                                                                        <p class="text-[12px] text-muted-foreground mt-1 flex items-center gap-1.5">
                                                                                                                                                                <CircleDot class="size-3" aria-hidden="true" /> {v.instructor}
                                                                                                                                                                {pct() > 0 && !completed() && <span class="ml-auto text-primary tabular">{pct()}% watched</span>}
                                                                                                                                                        </p>
                                                                                                                                                </div>
                                                                                                                                        </button>
                                                                                                                                )
                                                                                                                        }}
                                                                                                                </For>
                                                                                                        </div>
                                                                                                </>
                                                                                        }
                                                                                >
                                                                                        <EmptyState
                                                                                                title="No lectures found"
                                                                                                hint={`Nothing matches “${query().trim()}” across ${app.videos.length} lectures — try an instructor, chapter or topic name.`}
                                                                                                icon={<GraduationCap class="size-6" aria-hidden="true" />}
                                                                                        />
                                                                                </Show>
                                                                        </Show>
                                                                </div>
                                                        }
                                                >
                                                        {/* LIVE — the stream stage, upcoming schedule and reminders, dressed
                                                            in the library's card language (rounded-xl border cards, subject
                                                            accent chips, pill rows). */}
                                                        <div class="flex-1 lg:overflow-y-auto lg:scroll-area pr-1 max-lg:pr-0 flex flex-col gap-3">
                                                                <Show
                                                                        when={liveNow()}
                                                                        fallback={
                                                                                <EmptyState title="No live class right now" hint="Check the upcoming sessions below — set a reminder so you don't miss the next one." icon={<Radio class="size-6" aria-hidden="true" />} />
                                                                        }
                                                                >
                                                                        <div class="rounded-xl border border-border bg-white/[0.03] overflow-hidden">
                                                                                <div class="relative aspect-video bg-gradient-to-br from-[oklch(0.24_0_0)] to-[oklch(0.1_0_0)] grid place-items-center">
                                                                                        <button
                                                                                                onClick={toggleStagePlay}
                                                                                                class={cn('grid place-items-center size-16 rounded-full bg-black/30 backdrop-blur border border-white/20 hover:scale-105 transition-transform', focusRing)}
                                                                                                aria-label={playing() ? 'Pause' : 'Play'}
                                                                                        >
                                                                                                <Show when={playing()} fallback={<Play class="size-6 fill-current translate-x-0.5" aria-hidden="true" />}>
                                                                                                        <Pause class="size-6 fill-current" aria-hidden="true" />
                                                                                                </Show>
                                                                                        </button>

                                                                                        <div class="absolute top-3 left-3 flex items-center gap-2">
                                                                                                <span class="flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-black">
                                                                                                        <span class="size-1.5 rounded-full bg-black animate-pulse" aria-hidden="true"></span> LIVE
                                                                                                </span>
                                                                                                <span class="flex items-center gap-1.5 rounded-full bg-black/40 backdrop-blur px-2.5 py-1 text-[12px] text-white">
                                                                                                        <Users class="size-3" aria-hidden="true" /> {viewers().toLocaleString()}
                                                                                                </span>
                                                                                        </div>
                                                                                        <span class="absolute top-3 right-3 rounded-full bg-black/40 backdrop-blur px-2.5 py-1 text-[12px] tabular text-white">
                                                                                                {String(hh()).padStart(2, '0')}:{String(mm()).padStart(2, '0')}:{String(ss()).padStart(2, '0')}
                                                                                        </span>

                                                                                        {/* live progress shimmer bar */}
                                                                                        <span class="absolute bottom-0 inset-x-0 h-1 bg-white/10 overflow-hidden" aria-hidden="true">
                                                                                                <span class="block h-full w-1/3 bg-white/90 animate-[live_3s_linear_infinite]"></span>
                                                                                        </span>
                                                                                </div>

                                                                                <div class="p-3 border-t border-border flex items-center justify-between gap-3 flex-wrap">
                                                                                        <div class="flex items-center gap-3 min-w-0">
                                                                                                <span
                                                                                                        class="grid place-items-center size-9 rounded-lg shrink-0"
                                                                                                        style={`background: color-mix(in oklch, ${liveAccent().color} 18%, transparent)`}
                                                                                                >
                                                                                                        <Radio class="size-4" style={`color: ${liveAccent().color}`} aria-hidden="true" />
                                                                                                </span>
                                                                                                <div class="min-w-0">
                                                                                                        <p class="text-sm font-medium truncate">{liveNow()!.topic}</p>
                                                                                                        <p class="text-[12px] text-muted-foreground flex items-center gap-2">
                                                                                                                <span>{liveNow()!.subject} · {liveNow()!.instructor}</span>
                                                                                                                <Show when={app.liveAttended}>
                                                                                                                        <span class="flex items-center gap-1 rounded-full bg-white/10 text-white/80 px-2 py-0.5">
                                                                                                                                <Check class="size-2.5" aria-hidden="true" /> Attended
                                                                                                                        </span>
                                                                                                                </Show>
                                                                                                        </p>
                                                                                                </div>
                                                                                        </div>
                                                                                        <button
                                                                                                onClick={() => {
                                                                                                        setLiked(!liked())
                                                                                                }}
                                                                                                class={cn(
                                                                                                        'grid place-items-center size-8 rounded-full bg-white/5 border border-border transition-colors',
                                                                                                        focusRing,
                                                                                                        liked() ? 'text-primary border-primary/40' : 'text-muted-foreground hover:text-foreground'
                                                                                                )}
                                                                                                aria-label="Like"
                                                                                                aria-pressed={liked() ? 'true' : 'false'}
                                                                                        >
                                                                                                <Heart class={cn('size-3.5', liked() && 'fill-current')} aria-hidden="true" />
                                                                                        </button>
                                                                                </div>
                                                                        </div>
                                                                </Show>

                                                                <p class="text-[12px] uppercase tracking-wider text-muted-foreground px-1">Upcoming Sessions</p>
                                                                <Show when={upcoming().length === 0}>
                                                                        <p class="text-xs text-muted-foreground px-1 -mt-1.5">Nothing scheduled yet — check back soon.</p>
                                                                </Show>
                                                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                                        <For each={upcoming()}>
                                                                                {(s, i) => {
                                                                                        const accentColor = createMemo(() => upcomingAccent().get(s.id) ?? '')
                                                                                        // Per-row reactive state (see subjects note above).
                                                                                        const reminded = createMemo(() => !!reminders()[s.id])
                                                                                        return (
                                                                                                <div
                                                                                                        class="flex items-center gap-3 rounded-xl border border-border bg-white/[0.02] p-3 animate-[fadeUp_0.35s_ease_both]"
                                                                                                        style={`animation-delay: ${Math.min(i() * 45, 320)}ms`}
                                                                                                >
                                                                                                        <span
                                                                                                                class="grid place-items-center size-9 rounded-lg shrink-0"
                                                                                                                style={`background: color-mix(in oklch, ${accentColor()} 18%, transparent)`}
                                                                                                        >
                                                                                                                <Radio class="size-4" style={`color: ${accentColor()}`} aria-hidden="true" />
                                                                                                        </span>
                                                                                                        <div class="min-w-0 flex-1">
                                                                                                                <p class="text-sm font-medium truncate">{s.topic}</p>
                                                                                                                <p class="text-[12px] text-muted-foreground">{s.subject} · {s.instructor}</p>
                                                                                                        </div>
                                                                                                        <div class="text-center shrink-0 w-10">
                                                                                                                <p class="text-base font-light tabular leading-none">
                                                                                                                        {s.startsInHours < 24 ? `${s.startsInHours}h` : `${Math.round(s.startsInHours / 24)}d`}
                                                                                                                </p>
                                                                                                                <p class="text-[12px] text-muted-foreground">to go</p>
                                                                                                        </div>
                                                                                                        <button
                                                                                                                onClick={() => toggleReminder(s.id, s.topic)}
                                                                                                                class={cn(
                                                                                                                        'grid place-items-center size-9 rounded-full border shrink-0 transition-colors',
                                                                                                                        focusRing,
                                                                                                                        reminded() ? 'bg-primary/15 border-primary/30 text-primary' : 'bg-white/5 border-border text-muted-foreground hover:text-foreground'
                                                                                                                )}
                                                                                                                aria-label={reminded() ? 'Remove reminder' : 'Set reminder'}
                                                                                                                aria-pressed={reminded() ? 'true' : 'false'}
                                                                                                        >
                                                                                                                <Show when={reminded()} fallback={<Bell class="size-4" aria-hidden="true" />}>
                                                                                                                        <BellRing class="size-4" aria-hidden="true" />
                                                                                                                </Show>
                                                                                                        </button>
                                                                                                </div>
                                                                                        )
                                                                                }}
                                                                        </For>
                                                                </div>
                                                        </div>
                                                </Show>
                                                        }
                                                >
                                                        {(lecture) => (
                                                                <div class="flex-1 min-h-0 lg:overflow-y-auto lg:scroll-area pr-1 max-lg:pr-0">
                                                                        <Key value={lecture().id}>
                                                                                {() => (
                                                                                        <LectureDetail
                                                                                                provider={lectureProvider!}
                                                                                                course={detailCourse()!}
                                                                                                chapter={detailChapter()!}
                                                                                                lecture={lecture()}
                                                                                                prev={prevLecture()}
                                                                                                next={nextLecture()}
                                                                                                onNavigate={handleLectureNavigate}
                                                                                                onBack={() => clearLecture()}
                                                                                        />
                                                                                )}
                                                                        </Key>
                                                                </div>
                                                        )}
                                                </Show>
                                                </Show>
                                        </GlassCard>
                                </div>
                        </Show>

                        {/* PORT-NOTE: the Svelte source declared these keyframes in a scoped
                            <style> block as `-global-live` — the -global- prefix kept the bare
                            `live` name that Tailwind's animate-[live_3s_linear_infinite]
                            references (app.css owns no `live` keyframes). Solid has no scoped
                            styles, so the keyframes render as a plain global <style> element. */}
                        <style>{`@keyframes live {
        0% {
                transform: translateX(-100%);
        }
        100% {
                transform: translateX(400%);
        }
}`}</style>
                </>
        )
}
