// ============================================================================
// LEARNING / LectureDetail — one lecture session: player + meta + panels.
// ----------------------------------------------------------------------------
// Owns the PlayerController lifecycle for the selected lecture:
//   - created via the provider adapter (resume position when supported)
//   - positions saved on pause, on leave (dispose), and every 5s playing
//   - local-provider completion: ≥95% watched → markVideoComplete +
//     addStudyHours, once per completion (deduped by the store)
// Panels adapt to provider capabilities: bookmarks only render when
// supported; notes always exist (they live in the store, tagged lecture:<id>).
// ============================================================================
import { createMemo, createSignal, For, onSettled, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
// PORT-NOTE: svelte-sonner's toast.success/toast.error collapse to
// `toast(msg, opts)` in '@/lib/toast' (same call shape, see module note).
import { toast } from '@/lib/toast'
import { Bookmark, Check, ChevronLeft, ChevronRight, Plus, StickyNote, X } from '@/components/icons'
import { GlassCard } from '@/components/ui'
import type {
        LearningChapter,
        LearningCourse,
        LearningLecture,
        PlayerTransportState,
        ProviderDescriptor,
} from '@/api/contracts/entities'
import type { PlayerController, PlayerEvent } from '@/api/contracts/providers'
import {
        addBookmark,
        bookmarksFor,
        completeLocalLecture,
        createPlayer,
        fmtClock,
        learning,
        removeBookmark,
        savePosition,
} from '@/services/learning'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { cn, timeAgo } from '@/lib/utils'
import PlayerStage from './PlayerStage'

interface LectureDetailProps {
        provider: ProviderDescriptor
        course: LearningCourse
        chapter: LearningChapter
        lecture: LearningLecture
        prev: LearningLecture | null
        next: LearningLecture | null
        onNavigate: (lecture: LearningLecture) => void
        onBack: () => void
}

// PORT-NOTE: the whole component is keyed by lecture id (the page's <Key>),
// so every prop is mount-stable and the $props() destructure keeps its
// reactivity contract — a new lecture re-creates this component entirely.
export default function LectureDetail(props: LectureDetailProps): JSX.Element {
        const { provider, course, chapter, lecture, prev, next, onNavigate, onBack } = props

        const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40'

        // Mount-time session snapshot: the page keys this component by lecture id,
        // so this copy is always the lecture this session belongs to. Capturing it
        // as a PLAIN object keeps the player $effect from re-running when the
        // service refreshes the catalog (new object identities, same ids).
        // svelte-ignore state_referenced_locally
        const sessionLecture: LearningLecture = { ...lecture }

        // --- player session state --------------------------------------------------
        const [player, setPlayer] = createSignal<PlayerController | null>(null)
        const [pState, setPState] = createSignal<PlayerTransportState>('idle')
        const [pPos, setPPos] = createSignal(0)
        const [pRate, setPRate] = createSignal(1)
        const [sessionSec, setSessionSec] = createSignal(0)
        const [pError, setPError] = createSignal('')
        let lastSaveAt = 0

        const resumeAt = createMemo(() => learning.positions[lecture.id] ?? 0)

        // Local lectures are the same ids as the store catalog videos — mirror the
        // workspace position into videoProgress so library cards, subject progress
        // and the Continue watching rail stay in sync with this player.
        function syncLocalProgress(sec: number) {
                if (sessionLecture.providerId !== 'delta-local' || sessionLecture.durationSec <= 0) return
                appStore.getState().setVideoProgress(
                        sessionLecture.id,
                        Math.min(1, Math.max(0, sec / sessionLecture.durationSec)),
                )
        }

        function saveNow() {
                if (!provider.capabilities.playbackPosition) return
                lastSaveAt = Date.now()
                savePosition(sessionLecture.id, pPos())
                syncLocalProgress(pPos())
        }

        function onCompleted() {
                const first = completeLocalLecture(sessionLecture)
                if (first) {
                        toast('Lecture completed', { description: `${sessionLecture.title} · study time logged` })
                }
                saveNow()
        }

        function checkCompletion() {
                if (sessionLecture.providerId !== 'delta-local') return
                if (sessionLecture.durationSec <= 0) return
                if (pPos() / sessionLecture.durationSec < 0.95) return
                onCompleted()
        }

        function onPlayerEvent(event: PlayerEvent) {
                switch (event.type) {
                        case 'ready': {
                                setPState('ready')
                                const snap = player()?.snapshot()
                                if (snap) setPPos(snap.positionSec)
                                break
                        }
                        case 'state': {
                                setPState(event.state)
                                if (event.state === 'paused') saveNow()
                                if (event.state === 'ended') {
                                        setPPos(sessionLecture.durationSec)
                                        onCompleted()
                                }
                                break
                        }
                        case 'time': {
                                setPPos(event.positionSec)
                                if (pState() === 'playing') setSessionSec((s) => s + 1)
                                if (Date.now() - lastSaveAt >= 5000) saveNow()
                                checkCompletion()
                                break
                        }
                        case 'ended': {
                                // transport already flipped to 'ended' via the state event
                                break
                        }
                        case 'error': {
                                setPError(event.message)
                                break
                        }
                }
        }

        // One session per mount (the page keys this component by lecture id).
        // PORT-NOTE: the Svelte $effect had no reactive reads — mount-only by
        // construction — so it maps to onSettled (v2's onMount) + returned cleanup.
        onSettled(() => {
                let disposed = false
                let unsubscribe: (() => void) | null = null
                setPState('idle')
                setPPos(0)
                setPRate(1)
                setSessionSec(0)
                setPError('')
                lastSaveAt = Date.now()
                // Seed the resume point from the library's saved video progress when
                // the workspace has no position for this local lecture yet.
                if (sessionLecture.providerId === 'delta-local' && sessionLecture.durationSec > 0) {
                        const prog = appStore.getState().videoProgress[sessionLecture.id]
                        const stored = learning.positions[sessionLecture.id] ?? 0
                        if (prog && prog.fraction > 0 && !prog.completed && stored < 5) {
                                savePosition(sessionLecture.id, prog.fraction * sessionLecture.durationSec)
                        }
                }
                void createPlayer(sessionLecture).then((ctrl) => {
                        if (disposed || !ctrl) return
                        setPlayer(ctrl)
                        setPPos(ctrl.snapshot().positionSec)
                        unsubscribe = ctrl.subscribe(onPlayerEvent)
                })
                return () => {
                        disposed = true
                        unsubscribe?.()
                        // leaving the lecture is a save point too
                        if (provider.capabilities.playbackPosition && pPos() >= 5) {
                                savePosition(sessionLecture.id, pPos())
                                syncLocalProgress(pPos())
                        }
                        player()?.dispose()
                        setPlayer(null)
                }
        })

        // --- transport callbacks (capability-guarded; PlayerStage renders only
        // the allowed controls, these guards keep programmatic callers honest) ---
        function doPlay() {
                if (!provider.capabilities.playbackControl) return
                player()?.send({ type: 'play' })
        }
        function doPause() {
                if (!provider.capabilities.playbackControl) return
                player()?.send({ type: 'pause' })
        }
        function doSeek(sec: number) {
                if (!provider.capabilities.seek) return
                player()?.send({ type: 'seek', toSec: sec })
                setPPos(sec)
        }
        function doRate(r: number) {
                if (!provider.capabilities.playbackControl) return
                player()?.send({ type: 'rate', value: r })
                setPRate(r)
        }

        // --- notes -------------------------------------------------------------------
        const lectureNotes = createMemo(() => app.notes.filter((n) => n.tags.includes(`lecture:${lecture.id}`)))

        function addLectureNote() {
                appStore.getState().addNote({
                        title: sessionLecture.title,
                        subject: course.subject,
                        content: '',
                        tags: ['lecture', `lecture:${sessionLecture.id}`],
                })
                toast('Note created', { description: sessionLecture.title })
        }

        function openNotesApp() {
                appStore.getState().setTab('notes')
        }

        // --- bookmarks ------------------------------------------------------------------
        const [bmLabel, setBmLabel] = createSignal('')
        const lectureBookmarks = createMemo(() => bookmarksFor(lecture.id))

        function addBm() {
                const bm = addBookmark(sessionLecture.id, pPos(), bmLabel())
                if (bm) {
                        toast('Bookmark added', { description: `${fmtClock(bm.positionSec)} · ${bm.label}` })
                        setBmLabel('')
                }
        }

        return (
                <div class="flex min-w-0 flex-col gap-4">
                        {/* Phone-only affordance: the detail replaces the tree below lg. */}
                        <button
                                type="button"
                                onClick={onBack}
                                class={cn('lg:hidden self-start flex items-center gap-1 rounded-full bg-white/[0.06] ring-1 ring-white/10 px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.12] hover:text-foreground', focusRing)}
                        >
                                <ChevronLeft class="size-3.5" aria-hidden="true" /> All lectures
                        </button>

                        {/* Player surface */}
                        <GlassCard class="flex min-w-0 flex-col gap-3 p-3 sm:p-4">
                                <PlayerStage
                                        caps={provider.capabilities}
                                        positionSec={pPos()}
                                        state={pState()}
                                        rate={pRate()}
                                        durationSec={lecture.durationSec}
                                        onPlay={doPlay}
                                        onPause={doPause}
                                        onSeek={doSeek}
                                        onRate={doRate}
                                />
                                <div class="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
                                        <Show when={pState() === 'playing'}>
                                                <p class="flex items-center gap-2 text-[12px] text-muted-foreground">
                                                        <span class="size-1.5 rounded-full bg-white live-dot" aria-hidden="true"></span>
                                                        Listening · {fmtClock(sessionSec())}
                                                </p>
                                        </Show>
                                        <Show when={pError()}>
                                                <p class="text-[12px] leading-relaxed text-muted-foreground" role="note">{pError()}</p>
                                        </Show>
                                </div>
                        </GlassCard>

                        {/* Meta + prev/next */}
                        <GlassCard class="min-w-0 p-4">
                                <div class="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2">
                                        <div class="min-w-0">
                                                <p class="truncate text-[12px] uppercase tracking-wider text-muted-foreground">
                                                        {course.title} · {chapter.title}
                                                </p>
                                                <h3 class="mt-1 text-base font-medium leading-snug">{lecture.title}</h3>
                                                <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
                                                        <span class="truncate">{lecture.instructor}</span>
                                                        <span class="tabular">{Math.round(lecture.durationSec / 60)} min</span>
                                                        <Show when={!lecture.completed && resumeAt() >= 5}>
                                                                <span class="tabular">resume {fmtClock(resumeAt())}</span>
                                                        </Show>
                                                </p>
                                        </div>
                                        <Show when={lecture.completed}>
                                                <span class="flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-medium text-white/85">
                                                        <Check class="size-3" aria-hidden="true" /> Completed
                                                </span>
                                        </Show>
                                </div>
                                <div class="mt-4 grid grid-cols-2 gap-2">
                                        <Show
                                                when={prev}
                                                keyed
                                                fallback={
                                                        <button
                                                                type="button"
                                                                disabled
                                                                class="flex min-w-0 cursor-not-allowed flex-col rounded-xl border border-dashed border-white/15 px-3 py-2 text-left opacity-50"
                                                        >
                                                                <span class="text-[12px] uppercase tracking-wider text-muted-foreground">Previous</span>
                                                                <span class="mt-0.5 text-[13px] text-muted-foreground">Start of the course</span>
                                                        </button>
                                                }
                                        >
                                                {(prev) => (
                                                        <button
                                                                type="button"
                                                                onClick={() => onNavigate(prev)}
                                                                class={cn('flex min-w-0 flex-col rounded-xl border border-border bg-white/[0.03] px-3 py-2 text-left transition-colors hover:bg-white/[0.08]', focusRing)}
                                                        >
                                                                <span class="flex items-center gap-1 text-[12px] uppercase tracking-wider text-muted-foreground">
                                                                        <ChevronLeft class="size-3 shrink-0" aria-hidden="true" /> Previous
                                                                </span>
                                                                <span class="mt-0.5 truncate text-[13px] font-medium">{prev.title}</span>
                                                                <span class="text-[12px] tabular text-muted-foreground">{Math.round(prev.durationSec / 60)} min</span>
                                                        </button>
                                                )}
                                        </Show>
                                        <Show
                                                when={next}
                                                keyed
                                                fallback={
                                                        <button
                                                                type="button"
                                                                disabled
                                                                class="flex min-w-0 cursor-not-allowed flex-col rounded-xl border border-dashed border-white/15 px-3 py-2 text-right opacity-50"
                                                        >
                                                                <span class="text-[12px] uppercase tracking-wider text-muted-foreground">Next</span>
                                                                <span class="mt-0.5 text-[13px] text-muted-foreground">End of the course</span>
                                                        </button>
                                                }
                                        >
                                                {(next) => (
                                                        <button
                                                                type="button"
                                                                onClick={() => onNavigate(next)}
                                                                class={cn('flex min-w-0 flex-col rounded-xl border border-border bg-white/[0.03] px-3 py-2 text-right transition-colors hover:bg-white/[0.08]', focusRing)}
                                                        >
                                                                <span class="flex items-center justify-end gap-1 text-[12px] uppercase tracking-wider text-muted-foreground">
                                                                        Next <ChevronRight class="size-3 shrink-0" aria-hidden="true" />
                                                                </span>
                                                                <span class="mt-0.5 truncate text-[13px] font-medium">{next.title}</span>
                                                                <span class="text-[12px] tabular text-muted-foreground">{Math.round(next.durationSec / 60)} min</span>
                                                        </button>
                                                )}
                                        </Show>
                                </div>
                        </GlassCard>

                        {/* Panels: notes (store-backed) + bookmarks (capability-gated) */}
                        <div class="grid min-w-0 gap-4 xl:grid-cols-2">
                                <GlassCard class="flex min-w-0 flex-col gap-3 p-4">
                                        <div class="flex items-center justify-between gap-2">
                                                <p class="flex items-center gap-1.5 text-[12px] uppercase tracking-wider text-muted-foreground">
                                                        <StickyNote class="size-3.5" aria-hidden="true" /> Lecture notes
                                                </p>
                                                <span class="tabular text-[12px] text-muted-foreground">{lectureNotes().length}</span>
                                        </div>
                                        <button
                                                type="button"
                                                onClick={addLectureNote}
                                                class={cn('self-start flex items-center gap-1.5 rounded-full bg-cream text-cream-foreground px-3.5 py-1.5 text-xs font-medium transition-opacity hover:opacity-90', focusRing)}
                                        >
                                                <Plus class="size-3.5" aria-hidden="true" /> Add note for this lecture
                                        </button>
                                        <Show
                                                when={lectureNotes().length === 0}
                                                fallback={
                                                        <ul class="flex flex-col gap-1.5">
                                                                <For each={lectureNotes().slice(0, 5)}>
                                                                        {(n) => (
                                                                                <li class="min-w-0 rounded-xl border border-border bg-white/[0.03] px-3 py-2">
                                                                                        <p class="truncate text-[13px] font-medium">{n.title}</p>
                                                                                        <p class="mt-0.5 text-[12px] text-muted-foreground">
                                                                                                {n.content.trim() ? 'Has content' : 'Empty — open in Notes to write'} · {timeAgo(n.updatedAt)}
                                                                                        </p>
                                                                                </li>
                                                                        )}
                                                                </For>
                                                        </ul>
                                                }
                                        >
                                                <p class="text-[12px] leading-relaxed text-muted-foreground">
                                                        No notes tagged for this lecture yet.
                                                </p>
                                        </Show>
                                        <button
                                                type="button"
                                                onClick={openNotesApp}
                                                class={cn('mt-auto self-start flex items-center gap-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground', focusRing)}
                                        >
                                                Open in Notes <ChevronRight class="size-3" aria-hidden="true" />
                                        </button>
                                </GlassCard>

                                <Show when={provider.capabilities.bookmarks}>
                                        <GlassCard class="flex min-w-0 flex-col gap-3 p-4">
                                                <div class="flex items-center justify-between gap-2">
                                                        <p class="text-[12px] uppercase tracking-wider text-muted-foreground">Bookmarks</p>
                                                        <span class="tabular text-[12px] text-muted-foreground">{lectureBookmarks().length}</span>
                                                </div>
                                                <div class="flex gap-2">
                                                        <input
                                                                value={bmLabel()}
                                                                onInput={(e) => setBmLabel(e.currentTarget.value)}
                                                                type="text"
                                                                placeholder="Label (optional)"
                                                                aria-label="Bookmark label"
                                                                class="h-8 min-w-0 flex-1 rounded-lg border border-border bg-white/5 px-3 text-[13px] text-foreground placeholder:text-muted-foreground/60 outline-none transition-all focus:border-white/25 focus:ring-2 focus:ring-white/10"
                                                        />
                                                        <button
                                                                type="button"
                                                                onClick={addBm}
                                                                class={cn('flex shrink-0 items-center gap-1.5 rounded-full bg-cream text-cream-foreground px-3.5 py-1.5 text-xs font-medium tabular transition-opacity hover:opacity-90', focusRing)}
                                                        >
                                                                <Bookmark class="size-3.5" aria-hidden="true" /> {fmtClock(pPos())}
                                                        </button>
                                                </div>
                                                <Show
                                                        when={lectureBookmarks().length === 0}
                                                        fallback={
                                                                <ul class="flex flex-col gap-1.5">
                                                                        <For each={lectureBookmarks()}>
                                                                                {(bm) => (
                                                                                        <li class="flex min-w-0 items-center gap-2">
                                                                                                <button
                                                                                                        type="button"
                                                                                                        onClick={() => doSeek(bm.positionSec)}
                                                                                                        title={`Jump to ${fmtClock(bm.positionSec)}`}
                                                                                                        class={cn('flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-border bg-white/[0.03] px-3 py-2 transition-colors hover:bg-white/[0.08]', focusRing)}
                                                                                                >
                                                                                                        <span class="truncate text-[13px] font-medium">{bm.label}</span>
                                                                                                        <span class="shrink-0 tabular text-[12px] text-muted-foreground">{fmtClock(bm.positionSec)}</span>
                                                                                                </button>
                                                                                                <button
                                                                                                        type="button"
                                                                                                        onClick={() => removeBookmark(sessionLecture.id, bm.id)}
                                                                                                        aria-label={`Remove bookmark ${bm.label}`}
                                                                                                        class={cn('grid size-8 shrink-0 place-items-center rounded-full bg-white/[0.05] text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground', focusRing)}
                                                                                                >
                                                                                                        <X class="size-3.5" aria-hidden="true" />
                                                                                                </button>
                                                                                        </li>
                                                                                )}
                                                                        </For>
                                                                </ul>
                                                        }
                                                >
                                                        <p class="text-[12px] leading-relaxed text-muted-foreground">
                                                                No bookmarks yet — add one at any moment.
                                                        </p>
                                                </Show>
                                        </GlassCard>
                                </Show>
                        </div>
                </div>
        )
}
