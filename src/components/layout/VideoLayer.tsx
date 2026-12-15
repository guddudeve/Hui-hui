import { createEffect, createMemo, createSignal, For, onSettled, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { toast } from '@/lib/toast'
import {
        Play, Pause, X, Maximize2, Minimize2, PictureInPicture2, SkipBack, SkipForward,
        Volume2, Gauge, Heart, Bookmark, Download, ListVideo, PanelRightClose, PanelRightOpen,
} from '@/components/icons'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { getVideo } from '@/data/content/video-data'
import { fmtDuration } from '@/data/content/content-types'
import { cn } from '@/lib/utils'

const SUBJECT_POSTER: Record<string, string> = {
        physics: 'from-[oklch(0.3_0_0)] to-[oklch(0.17_0_0)]',
        chemistry: 'from-[oklch(0.28_0_0)] to-[oklch(0.16_0_0)]',
        maths: 'from-[oklch(0.26_0_0)] to-[oklch(0.15_0_0)]',
        biology: 'from-[oklch(0.24_0_0)] to-[oklch(0.14_0_0)]',
        cs: 'from-[oklch(0.22_0_0)] to-[oklch(0.13_0_0)]',
        english: 'from-[oklch(0.2_0_0)] to-[oklch(0.12_0_0)]',
}

export default function VideoLayer(): JSX.Element {
        const [maximized, setMaximized] = createSignal(false)
        const [showQueue, setShowQueue] = createSignal(true)
        let containerRef: HTMLElement | undefined

        // Shared playback engine — advances store progress while playing. The
        // legacy React hook (usePlayback) became a factory: one instance runs the
        // theater, one runs picture-in-picture.
        function createPlayback(getVideoId: () => string | null) {
                const [playing, setPlaying] = createSignal(true)
                const [speed, setSpeed] = createSignal(1)
                let acc = 0

                // Reset playback state when the opened video changes (the React port
                // used an adjust-during-render pattern; this effect re-runs on the same
                // trigger — a changed video id).
                createEffect(
                        () => getVideoId(),
                        () => {
                                setPlaying(true)
                        },
                )

                createEffect(
                        () => ({ videoId: getVideoId(), playing: playing() }),
                        ({ videoId, playing: isPlaying }) => {
                                if (!isPlaying || !videoId) return
                                const video = getVideo(videoId)
                                if (!video) return
                                const iv = setInterval(() => {
                                        const cur = appStore.getState().videoProgress[videoId]?.fraction ?? 0
                                        // Replay: playing a finished lecture restarts it from 0 instead of
                                        // re-firing the completion toast on every tick
                                        const from = cur >= 1 ? 0 : cur
                                        const next = Math.min(1, from + (speed() * 1) / video.durationSec)
                                        appStore.getState().setVideoProgress(videoId, next)
                                        // bump study hours occasionally
                                        acc += speed()
                                        if (acc > 60) {
                                                acc = 0
                                        }
                                        if (next >= 1) {
                                                setPlaying(false)
                                                // PORT-NOTE: svelte-sonner's toast.success maps to plain toast() —
                                                // the ported toast module has one call shape, toast(msg, { description }).
                                                toast('Video completed', { description: video.title })
                                        }
                                }, 250)
                                return () => clearInterval(iv)
                        },
                )

                return {
                        get playing() {
                                return playing()
                        },
                        set playing(v: boolean) {
                                setPlaying(v)
                        },
                        get speed() {
                                return speed()
                        },
                        set speed(v: number) {
                                setSpeed(v)
                        },
                }
        }

        const theater = createPlayback(() => app.theaterVideoId)
        const pip = createPlayback(() => app.pipVideoId)

        // Catalog content comes from the in-app DB via the store (Task 27). The
        // deriveds read `app.videos` so hydrate/refresh keeps them tracked.
        const theaterVideo = createMemo(() => {
                const id = app.theaterVideoId
                if (!id) return null
                return app.videos.find((v) => v.id === id) ?? null
        })
        const pipVideo = createMemo(() => {
                const id = app.pipVideoId
                if (!id) return null
                return app.videos.find((v) => v.id === id) ?? null
        })
        const theaterFraction = createMemo(() => app.theaterVideoId ? (app.videoProgress[app.theaterVideoId]?.fraction ?? 0) : 0)
        const pipFraction = createMemo(() => app.pipVideoId ? (app.videoProgress[app.pipVideoId]?.fraction ?? 0) : 0)

        // Up next list
        const upNext = createMemo(() => {
                const id = app.theaterVideoId
                if (!id) return []
                const cur = getVideo(id)
                return app.videos.filter((v) => v.chapterId === cur?.chapterId && v.id !== id).slice(0, 6)
        })

        function onKey(e: KeyboardEvent) {
                const theaterVideoId = app.theaterVideoId
                if (!theaterVideoId) return
                const el = document.activeElement
                const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable)
                if (typing) return
                const dur = theaterVideo()?.durationSec ?? 1
                const seek = (deltaSec: number) =>
                        appStore.getState().setVideoProgress(
                                theaterVideoId,
                                Math.max(0, Math.min(1, theaterFraction() + deltaSec / dur))
                        )
                if (e.key === 'Escape') {
                        if (maximized()) {
                                setMaximized(false)
                                document.exitFullscreen?.().catch(() => {})
                        } else app.closeTheater()
                        return
                }
                if (e.code === 'Space') {
                        e.preventDefault()
                        theater.playing = !theater.playing
                        return
                }
                if (e.key === 'ArrowRight') {
                        e.preventDefault()
                        seek(10)
                        return
                }
                if (e.key === 'ArrowLeft') {
                        e.preventDefault()
                        seek(-10)
                        return
                }
                if (e.key === 'f' || e.key === 'F') {
                        e.preventDefault()
                        if (!maximized()) {
                                containerRef?.requestFullscreen?.().catch(() => {})
                                setMaximized(true)
                        } else {
                                document.exitFullscreen?.().catch(() => {})
                                setMaximized(false)
                        }
                        return
                }
                if (e.key === 'n' || e.key === 'N') {
                        const cur = getVideo(theaterVideoId)
                        const next = app.videos.find((v) => v.chapterId === cur?.chapterId && v.number === (cur?.number ?? 0) + 1)
                        if (next) app.openTheater(next.id)
                }
                if (e.key === 'q' || e.key === 'Q') {
                        e.preventDefault()
                        setShowQueue(!showQueue())
                }
        }

        // <svelte:window onkeydown> — registered on mount with cleanup.
        onSettled(() => {
                window.addEventListener('keydown', onKey)
                return () => window.removeEventListener('keydown', onKey)
        })

        // Keep `maximized` in sync when the user leaves fullscreen via native UI/Escape
        onSettled(() => {
                const onFsChange = () => {
                        if (!document.fullscreenElement) setMaximized(false)
                }
                document.addEventListener('fullscreenchange', onFsChange)
                return () => document.removeEventListener('fullscreenchange', onFsChange)
        })

        const seekbar = (fraction: number, onSeek: (f: number) => void): JSX.Element => (
                <div
                        class="group relative h-1.5 w-full cursor-pointer rounded-full bg-white/15"
                        role="presentation"
                        onClick={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect()
                                onSeek(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)))
                        }}
                >
                        <div class="absolute inset-y-0 left-0 rounded-full bg-primary" style={`width: ${fraction * 100}%`}></div>
                        {/* chapter markers */}
                        <For each={[0.25, 0.5, 0.75]}>
                                {(m) => <span class="absolute top-1/2 size-1 -translate-y-1/2 rounded-full bg-white/40" style={`left: ${m * 100}%`}></span>}
                        </For>
                        <span
                                class="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cream opacity-0 group-hover:opacity-100 transition-opacity"
                                style={`left: ${fraction * 100}%`}
                        ></span>
                </div>
        )

        return (
                <>
                        {/* THEATER */}
                        <Show when={app.theaterVideoId && theaterVideo()}>
                                {/* Click shield: closes only when the click lands on the backdrop itself
                                        (e.target === e.currentTarget) — the legacy inner box used stopPropagation
                                        to the exact same effect. */}
                                <div
                                        class="fixed inset-0 z-[90] grid place-items-center bg-black/80 backdrop-blur-sm"
                                        role="presentation"
                                        onClick={(e) => {
                                                if (e.target === e.currentTarget) app.closeTheater()
                                        }}
                                >
                                        <div
                                                ref={(el) => (containerRef = el)}
                                                class={cn(
                                                        'glass-strong overflow-hidden elev-3',
                                                        maximized()
                                                                ? 'fixed inset-0 rounded-none'
                                                                : // Near-fullscreen on phones/tablets (the old 80vw box crushed the
                                                                        // stage against the sidebar), generous 94vw × 90vh stage on desktop
                                                                        'fixed inset-2 rounded-xl sm:inset-3 md:static md:w-[94vw] md:h-[90vh] md:max-w-[1720px] md:rounded-2xl'
                                                )}
                                        >
                                                <div class="flex h-full">
                                                        {/* Player */}
                                                        <div class="flex-1 flex flex-col min-w-0">
                                                                <div class={cn('relative flex-1 bg-gradient-to-br grid place-items-center', SUBJECT_POSTER[theaterVideo()!.subjectId] ?? 'from-[oklch(0.28_0_0)] to-[oklch(0.16_0_0)]')}>
                                                                        <button
                                                                                onClick={() => (theater.playing = !theater.playing)}
                                                                                class="grid place-items-center size-20 md:size-24 rounded-full bg-black/30 backdrop-blur border border-white/20 hover:scale-105 transition-transform"
                                                                                aria-label={theater.playing ? 'Pause' : 'Play'}
                                                                        >
                                                                                {theater.playing ? (
                                                                                        <Pause class="size-8 md:size-10 fill-current" />
                                                                                ) : (
                                                                                        <Play class="size-8 md:size-10 fill-current translate-x-0.5" />
                                                                                )}
                                                                        </button>
                                                                        <span class="absolute top-4 left-4 text-xs text-white/70">{app.subjects.find((s) => s.id === theaterVideo()!.subjectId)?.name}</span>
                                                                        <div class="absolute top-4 right-4 flex items-center gap-2">
                                                                                {/* Restore the queue when collapsed — desktop only (mobile never shows it) */}
                                                                                {!showQueue() ? (
                                                                                        <button
                                                                                                onClick={() => setShowQueue(true)}
                                                                                                class="hidden lg:grid place-items-center size-9 rounded-full bg-black/30 hover:bg-black/50"
                                                                                                aria-label="Show Up Next queue"
                                                                                                title="Show Up Next queue (Q)"
                                                                                        >
                                                                                                <PanelRightOpen class="size-4" />
                                                                                        </button>
                                                                                ) : null}
                                                                                <button onClick={() => app.closeTheater()} class="grid place-items-center size-9 rounded-full bg-black/30 hover:bg-black/50" aria-label="Close">
                                                                                        <X class="size-4" />
                                                                                </button>
                                                                        </div>
                                                                </div>
                                                                {/* Controls */}
                                                                <div class="p-4 space-y-3 border-t border-border bg-card/60">
                                                                        {seekbar(theaterFraction(), (f) => appStore.getState().setVideoProgress(app.theaterVideoId!, f))}
                                                                        <div class="flex items-center gap-3 text-muted-foreground">
                                                                                <button onClick={() => (theater.playing = !theater.playing)} class="text-foreground hover:text-primary">
                                                                                        {theater.playing ? <Pause class="size-5" /> : <Play class="size-5" />}
                                                                                </button>
                                                                                <button onClick={() => appStore.getState().setVideoProgress(app.theaterVideoId!, Math.max(0, theaterFraction() - 10 / theaterVideo()!.durationSec))} class="hover:text-foreground"><SkipBack class="size-4" /></button>
                                                                                <button onClick={() => appStore.getState().setVideoProgress(app.theaterVideoId!, Math.min(1, theaterFraction() + 10 / theaterVideo()!.durationSec))} class="hover:text-foreground"><SkipForward class="size-4" /></button>
                                                                                <span class="text-xs tabular">{fmtDuration(Math.round(theaterFraction() * theaterVideo()!.durationSec))} / {fmtDuration(theaterVideo()!.durationSec)}</span>
                                                                                <div class="flex-1"></div>
                                                                                <button
                                                                                        onClick={() => (theater.speed = theater.speed >= 2 ? 1 : theater.speed + 0.5)}
                                                                                        class="flex items-center gap-1 rounded-full bg-white/5 px-2 py-1 text-xs hover:text-foreground"
                                                                                >
                                                                                        <Gauge class="size-3.5" /> {theater.speed}x
                                                                                </button>
                                                                                <Volume2 class="size-4" />
                                                                                <button onClick={() => app.enterPip()} class="hover:text-foreground" aria-label="Picture in picture"><PictureInPicture2 class="size-4" /></button>
                                                                                <button
                                                                                        onClick={() => {
                                                                                                if (!maximized()) {
                                                                                                        containerRef?.requestFullscreen?.().catch(() => {})
                                                                                                        setMaximized(true)
                                                                                                } else {
                                                                                                        document.exitFullscreen?.().catch(() => {})
                                                                                                        setMaximized(false)
                                                                                                }
                                                                                        }}
                                                                                        class="hover:text-foreground"
                                                                                        aria-label="Fullscreen"
                                                                                >
                                                                                        {maximized() ? <Minimize2 class="size-4" /> : <Maximize2 class="size-4" />}
                                                                                </button>
                                                                        </div>
                                                                        <div class="flex items-center justify-between">
                                                                                <div class="min-w-0">
                                                                                        <p class="text-sm font-medium truncate">{theaterVideo()!.title}</p>
                                                                                        <p class="text-xs text-muted-foreground">{theaterVideo()!.instructor}</p>
                                                                                </div>
                                                                                <div class="flex items-center gap-2 text-muted-foreground">
                                                                                        <button class="grid place-items-center size-8 rounded-full bg-white/5 hover:text-primary"><Heart class="size-4" /></button>
                                                                                        <button class="grid place-items-center size-8 rounded-full bg-white/5 hover:text-primary"><Bookmark class="size-4" /></button>
                                                                                        <button class="grid place-items-center size-8 rounded-full bg-white/5 hover:text-primary"><Download class="size-4" /></button>
                                                                                </div>
                                                                        </div>
                                                                </div>
                                                        </div>

                                                        {/* Up Next sidebar — collapsible so the lecture can take the full stage */}
                                                        <Show when={!maximized() && showQueue()}>
                                                                <div class="hidden lg:flex w-72 shrink-0 border-l border-border bg-card/40 flex-col">
                                                                        <div class="flex items-center gap-2 p-4 border-b border-border">
                                                                                <ListVideo class="size-4 text-primary" />
                                                                                <span class="text-sm font-medium">Up Next</span>
                                                                                <button
                                                                                        onClick={() => setShowQueue(false)}
                                                                                        class="ml-auto grid place-items-center size-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-white/5"
                                                                                        aria-label="Hide Up Next queue"
                                                                                        title="Hide queue (Q) — bigger player"
                                                                                >
                                                                                        <PanelRightClose class="size-4" />
                                                                                </button>
                                                                        </div>
                                                                        <div class="flex-1 overflow-y-auto scroll-thin p-2 space-y-1">
                                                                                <For each={upNext()}>
                                                                                        {(v) => (
                                                                                                <button onClick={() => app.openTheater(v.id)} class="w-full flex gap-3 rounded-xl p-2 hover:bg-white/5 text-left">
                                                                                                        <span class={cn('relative grid place-items-center w-24 h-14 shrink-0 rounded-lg bg-gradient-to-br', SUBJECT_POSTER[v.subjectId])}>
                                                                                                                <Play class="size-4 opacity-80" />
                                                                                                                {app.videoProgress[v.id]?.completed ? (
                                                                                                                        <span class="absolute bottom-1 right-1 size-2 rounded-full bg-primary"></span>
                                                                                                                ) : null}
                                                                                                        </span>
                                                                                                        <span class="min-w-0 flex-1">
                                                                                                                <span class="block text-xs font-medium line-clamp-2">{v.title}</span>
                                                                                                                <span class="block text-[12px] text-muted-foreground mt-1">{v.instructor} · {fmtDuration(v.durationSec)}</span>
                                                                                                        </span>
                                                                                                </button>
                                                                                        )}
                                                                                </For>
                                                                        </div>
                                                                </div>
                                                        </Show>
                                                </div>
                                        </div>
                                </div>
                        </Show>

                        {/* PIP */}
                        <Show when={app.pipVideoId && pipVideo()}>
                                <div class="fixed bottom-5 right-5 z-[95] w-[22rem] max-w-[calc(100vw-2.5rem)] rounded-xl overflow-hidden glass-strong elev-3">
                                        <div
                                                class={cn('relative h-52 bg-gradient-to-br grid place-items-center cursor-pointer', SUBJECT_POSTER[pipVideo()!.subjectId])}
                                                role="button"
                                                tabindex="0"
                                                onClick={() => app.restoreFromPip()}
                                                onKeyDown={(e) => {
                                                        if (e.key === 'Enter' || e.key === ' ') {
                                                                e.preventDefault()
                                                                app.restoreFromPip()
                                                        }
                                                }}
                                        >
                                                <button
                                                        onClick={(e) => {
                                                                e.stopPropagation()
                                                                pip.playing = !pip.playing
                                                        }}
                                                        class="grid place-items-center size-12 rounded-full bg-black/30 border border-white/20"
                                                >
                                                        {pip.playing ? <Pause class="size-5" /> : <Play class="size-5 translate-x-0.5" />}
                                                </button>
                                                <button
                                                        onClick={(e) => {
                                                                e.stopPropagation()
                                                                app.closePip()
                                                        }}
                                                        class="absolute top-2 right-2 grid place-items-center size-7 rounded-full bg-black/40 hover:bg-black/60"
                                                        aria-label="Close PiP"
                                                >
                                                        <X class="size-3.5" />
                                                </button>
                                                <span class="absolute bottom-0 inset-x-0 h-1 bg-white/15">
                                                        <span class="block h-full bg-primary" style={`width: ${pipFraction() * 100}%`}></span>
                                                </span>
                                        </div>
                                        <div class="p-2.5">
                                                <p class="text-xs font-medium truncate">{pipVideo()!.title}</p>
                                                <p class="text-[12px] text-muted-foreground">{pipVideo()!.instructor}</p>
                                        </div>
                                </div>
                        </Show>
                </>
        )
}
