// ============================================================================
// Focus Studio — /focus (§11F). Timer hero, today strip, 7-day chart, history.
// ----------------------------------------------------------------------------
// ARCHITECTURE (one source of truth): the STORE owns the running focus block
// (focusLenMin / focusLeft / focusRunning) and its completion accounting —
// this page drives exactly the store actions through the same $effect interval
// pattern as WidgetFocusTimer, nothing more. Everything AROUND the block
// (mode presets, the break phase, session history, stats) lives in
// focus.service.svelte.ts; this component is pure presentation over
// `app` (store) + `focusStudio` (service) state.
// ============================================================================
import { createEffect, createMemo, For, onSettled, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { GlassCard, ProgressRing } from '@/components/ui'
import { isEnabled } from '@/services/packages.service.solid'
import {
                focusStudio,
                selectMode,
                setCustomBreakMin,
                setCustomFocusMin,
                pauseBreak,
                resumeBreak,
                skipBreak,
                tickBreak,
                presetFor,
                deriveFocusStats,
} from '@/services/focus.service.solid'
import SessionHistory from './SessionHistory'
import { cn } from '@/lib/utils'
import type { IconComponent } from '@/lib/icon-type'
import type { FocusModeId } from '@/api/contracts/entities'
import {
                Timer,
                Play,
                Pause,
                RotateCcw,
                SkipForward,
                Puzzle,
                Clock,
                Target,
                ListChecks,
                Flame,
                Activity,
} from '@/components/icons'

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40'
const ANIM = 'animate-[fadeUp_0.45s_ease_both]'

const primaryBtn =
                'flex items-center gap-1.5 rounded-full bg-cream text-cream-foreground px-4 py-1.5 text-xs font-medium transition-opacity hover:opacity-90'
const ghostBtn =
                'flex items-center gap-1.5 rounded-full bg-white/[0.07] px-4 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground'
const iconBtn =
                'grid place-items-center size-8 rounded-full bg-white/[0.07] text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground'
const inputCls = 'w-14 rounded-lg border border-border bg-white/5 px-2 py-1 text-center text-xs tabular text-foreground'

const MODES: { id: FocusModeId; label: string }[] = [
                { id: 'deep', label: 'Deep Work' },
                { id: 'standard', label: 'Standard' },
                { id: 'quick', label: 'Quick' },
                { id: 'custom', label: 'Custom' },
]

// Today strip — the `{#snippet statTile(...)}` block becomes a local component
// (PORT-NOTE: props stay reactive — the values stream from the live stats).
function StatTile(props: { icon: IconComponent; label: string; value: string; suffix: string; barPct: number | null }): JSX.Element {
                const Ic = props.icon
                const barPct = () => props.barPct ?? 0
                return (
                                <GlassCard class="p-4">
                                                <span class="flex items-center gap-1.5 text-xs text-muted-foreground"><Ic class="size-4" aria-hidden="true" /> {props.label}</span>
                                                <div class="mt-2 flex flex-wrap items-end gap-1.5">
                                                                <span class="text-3xl font-light tabular leading-none">{props.value}</span>
                                                                <Show when={props.suffix}><span class="mb-0.5 text-sm text-muted-foreground">{props.suffix}</span></Show>
                                                </div>
                                                <Show when={props.barPct !== null}>
                                                                <div
                                                                                class="mt-3 h-1.5 overflow-hidden rounded-full bg-white/5"
                                                                                role="progressbar"
                                                                                aria-valuemin={0}
                                                                                aria-valuemax={100}
                                                                                aria-valuenow={Math.min(100, Math.max(0, barPct()))}
                                                                                aria-label={`${props.label} progress`}
                                                                >
                                                                                <div class="h-full rounded-full bg-cream transition-all" style={`width: ${Math.min(100, Math.max(0, barPct()))}%`}></div>
                                                                </div>
                                                </Show>
                                </GlassCard>
                )
}

export default function FocusStudioPage(props?: { embedded?: boolean }): JSX.Element {

                // --- tab wake: recompute wall-clock the moment this page becomes visible -------
                // (the service's accounting is timestamp-based and self-corrects on its next
                // tick; this just snaps the break display instead of waiting a second.)
                onSettled(() => {
                                const onWake = () => {
                                                if (document.visibilityState === 'visible') tickBreak()
                                }
                                document.addEventListener('visibilitychange', onWake)
                                window.addEventListener('focus', onWake)
                                return () => {
                                                document.removeEventListener('visibilitychange', onWake)
                                                window.removeEventListener('focus', onWake)
                                }
                })

                // --- document.title mirror (restored by the effect's cleanup on pause,
                // completion and unmount) ------------------------------------------------------
                createEffect(
                                () => ({ running: app.focusRunning, left: app.focusLeft }),
                                (v) => {
                                                if (!v.running) return
                                                const left = Math.max(0, v.left)
                                                const mmss = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`
                                                const prev = document.title
                                                document.title = `▸ ${mmss} · Focus — Project Delta`
                                                return () => {
                                                                document.title = prev
                                                }
                                },
                )

                // --- presentation state ----------------------------------------------------------
                const preset = createMemo(() => presetFor(focusStudio.mode, app.focusLenMin, focusStudio.customBreakMin))
                const focusTotalSec = createMemo(() => Math.max(1, app.focusLenMin * 60))
                const inBreak = createMemo(() => focusStudio.break.lenMs > 0)

                const breakElapsedMs = createMemo(() => {
                                const b = focusStudio.break
                                if (b.lenMs <= 0) return 0
                                const live = b.running && b.lastAt !== null ? Date.now() - b.lastAt : 0
                                return Math.min(b.accumMs + live, b.lenMs)
                })
                const breakLeftSec = createMemo(() => Math.max(0, Math.ceil((focusStudio.break.lenMs - breakElapsedMs()) / 1000)))

                const ringPct = createMemo(() => {
                                if (inBreak()) {
                                                const len = focusStudio.break.lenMs
                                                return len > 0 ? Math.min(1, breakElapsedMs() / len) : 0
                                }
                                return Math.max(0, 1 - app.focusLeft / focusTotalSec())
                })

                const displaySec = createMemo(() => (inBreak() ? breakLeftSec() : Math.max(0, app.focusLeft)))
                const clock = createMemo(
                                () => `${String(Math.floor(displaySec() / 60)).padStart(2, '0')}:${String(displaySec() % 60).padStart(2, '0')}`,
                )

                const phaseLabel = createMemo(() => {
                                if (inBreak()) {
                                                const mins = Math.round(focusStudio.break.lenMs / 60000)
                                                return focusStudio.break.running ? `Break · ${mins} min` : `Break paused · ${mins} min`
                                }
                                const tag = `${preset().label} ${preset().focusMin}/${preset().breakMin}`
                                if (app.focusRunning) return `Focus · ${tag}`
                                if (app.focusLeft < focusTotalSec()) return `Paused · ${tag}`
                                return `Ready · ${tag}`
                })

                const stats = createMemo(() => deriveFocusStats(focusStudio.history))
                const goalMin = createMemo(() => Math.max(0, Math.round(app.dailyGoalHours * 60)))
                const goalPct = createMemo(() => (goalMin() > 0 ? Math.min(100, Math.round((stats().todayMin / goalMin()) * 100)) : 0))

                const weekMax = createMemo(() => Math.max(1, ...stats().series.map((p) => p.minutes)))
                const chartSummary = createMemo(
                                () => `Focus minutes per day, last 7 days: ${stats().series.map((p) => `${p.label} ${p.minutes}m`).join(', ')}`,
                )

                function barHeight(minutes: number): number {
                                if (minutes <= 0) return 0
                                return Math.max(4, Math.round((minutes / weekMax()) * 100))
                }

                function toggleFocus(): void {
                                if (app.focusRunning) appStore.getState().pauseFocus()
                                else appStore.getState().startFocus()
                }

                function toggleBreak(): void {
                                if (focusStudio.break.running) pauseBreak()
                                else resumeBreak()
                }

                return (
                                <Show
                                                when={isEnabled('delta.focus')}
                                                fallback={
                                                                // Package gate: Focus Studio is off — offer the way back in.
                                                                <div class="grid place-items-center py-24">
                                                                                <GlassCard class="flex w-[92vw] max-w-md flex-col items-center gap-3 p-8 text-center">
                                                                                                <span class="grid place-items-center size-12 rounded-2xl border border-border bg-white/5 text-muted-foreground">
                                                                                                                <Puzzle class="size-6" aria-hidden="true" />
                                                                                                </span>
                                                                                                <h2 class="text-lg font-light">Focus Studio is disabled</h2>
                                                                                                <p class="text-balance text-sm text-muted-foreground">
                                                                                                                The Focus package is turned off. Enable it in Settings to use the timer, breaks and session history.
                                                                                                </p>
                                                                                                <button
                                                                                                                onClick={() => {
                                                                                                                                appStore.getState().jumpToSettings()
                                                                                                                                appStore.getState().setTab('profile')
                                                                                                                }}
                                                                                                                class={cn(
                                                                                                                                'mt-1 flex items-center gap-1.5 rounded-full bg-cream px-4 py-2 text-sm font-medium text-cream-foreground transition-opacity hover:opacity-90',
                                                                                                                                focusRing,
                                                                                                                )}
                                                                                                >
                                                                                                                Enable in Settings
                                                                                                </button>
                                                                                </GlassCard>
                                                                </div>
                                                }
                                >
                                                {/* Reading column: the layout's default gutter applies (focus is not
                                                                                                full-bleed); this caps the line length and centers the studio. */}
                                                <div class={cn('mx-auto flex w-full max-w-3xl flex-col gap-4', props?.embedded ? 'py-1' : 'py-6')}>
                                                                {/* ================= 1 · Timer hero ================= */}
                                                                <GlassCard class={cn('p-5 sm:p-6', ANIM)}>
                                                                                <div class="flex flex-wrap items-center justify-between gap-3">
                                                                                                <span class="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                                                                                                                <Timer class="size-3.5" aria-hidden="true" /> Focus Studio
                                                                                                </span>
                                                                                                <span class="flex items-center gap-2">
                                                                                                                <Show when={app.focusRunning || focusStudio.break.running}>
                                                                                                                                <span class="live-dot size-2 rounded-full bg-primary" aria-hidden="true"></span>
                                                                                                                </Show>
                                                                                                                <span class="tabular text-[12px] text-muted-foreground">{app.focusSessionsToday} done today</span>
                                                                                                </span>
                                                                                </div>

                                                                                <div class="relative my-5 grid place-items-center">
                                                                                                <ProgressRing
                                                                                                                value={ringPct()}
                                                                                                                size={224}
                                                                                                                stroke={12}
                                                                                                                trackClass={inBreak() ? 'text-white/40' : 'text-white/10'}
                                                                                                                valueClass={inBreak() ? 'text-white/70' : 'text-primary'}
                                                                                                >
                                                                                                                <div class="px-8 text-center">
                                                                                                                                <p class="text-5xl font-light tabular leading-none tracking-tight">{clock()}</p>
                                                                                                                                <p class="mt-3 text-[12px] uppercase tracking-[0.14em] text-muted-foreground" aria-live="polite">
                                                                                                                                                {phaseLabel()}
                                                                                                                                </p>
                                                                                                                </div>
                                                                                                </ProgressRing>
                                                                                </div>

                                                                                <div class="flex flex-wrap items-center justify-center gap-2">
                                                                                                <Show
                                                                                                                when={inBreak()}
                                                                                                                fallback={
                                                                                                                                <>
                                                                                                                                                <button onClick={toggleFocus} class={cn(primaryBtn, focusRing)}>
                                                                                                                                                                <Show when={app.focusRunning} fallback={<Play class="size-3.5 fill-current" aria-hidden="true" />}>
                                                                                                                                                                                <Pause class="size-3.5 fill-current" aria-hidden="true" />
                                                                                                                                                                </Show>
                                                                                                                                                                {app.focusRunning ? 'Pause' : app.focusLeft < focusTotalSec() ? 'Resume' : 'Start'}
                                                                                                                                                </button>
                                                                                                                                                <button onClick={() => appStore.getState().resetFocus()} class={cn(iconBtn, focusRing)} aria-label="Reset timer">
                                                                                                                                                                <RotateCcw class="size-3.5" aria-hidden="true" />
                                                                                                                                                </button>
                                                                                                                                </>
                                                                                                                }
                                                                                                >
                                                                                                                <button onClick={toggleBreak} class={cn(primaryBtn, focusRing)}>
                                                                                                                                <Show when={focusStudio.break.running} fallback={<Play class="size-3.5 fill-current" aria-hidden="true" />}>
                                                                                                                                                <Pause class="size-3.5 fill-current" aria-hidden="true" />
                                                                                                                                </Show>
                                                                                                                                {focusStudio.break.running ? 'Pause break' : 'Resume break'}
                                                                                                                </button>
                                                                                                                <button onClick={() => skipBreak()} class={cn(ghostBtn, focusRing)}>
                                                                                                                                <SkipForward class="size-3.5" aria-hidden="true" /> Skip break
                                                                                                                </button>
                                                                                                </Show>
                                                                                </div>

                                                                                <div class="mt-4 flex flex-col items-center gap-3">
                                                                                                {/* Mode picker — locked while a block runs (a preset change re-plans
                                                                                                                                the NEXT block, never the one in flight). */}
                                                                                                <div class="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Focus mode">
                                                                                                                <For each={MODES}>
                                                                                                                                {(m) => (
                                                                                                                                                <button
                                                                                                                                                                onClick={() => selectMode(m.id)}
                                                                                                                                                                disabled={app.focusRunning}
                                                                                                                                                                aria-pressed={focusStudio.mode === m.id ? 'true' : 'false'}
                                                                                                                                                                class={cn(
                                                                                                                                                                                'rounded-full px-3 py-1 text-xs font-medium transition-all',
                                                                                                                                                                                focusStudio.mode === m.id
                                                                                                                                                                                                ? 'bg-cream text-cream-foreground elev-1'
                                                                                                                                                                                                : 'border border-border bg-white/5 text-muted-foreground hover:text-foreground',
                                                                                                                                                                                app.focusRunning && 'cursor-not-allowed opacity-40',
                                                                                                                                                                                focusRing,
                                                                                                                                                                )}
                                                                                                                                                >
                                                                                                                                                                {m.label}
                                                                                                                                                </button>
                                                                                                                                )}
                                                                                                                </For>
                                                                                                </div>
                                                                                                <Show when={focusStudio.mode === 'custom'}>
                                                                                                                {/* Custom: block length lives in the store (focusLenMin), break
                                                                                                                                                length is service state — both clamped on commit. */}
                                                                                                                <div class="flex flex-wrap items-center justify-center gap-2.5 text-[12px] text-muted-foreground">
                                                                                                                                <label for="custom-focus-min" class="uppercase tracking-[0.1em]">Focus</label>
                                                                                                                                <input
                                                                                                                                                id="custom-focus-min"
                                                                                                                                                type="number"
                                                                                                                                                min={5}
                                                                                                                                                max={120}
                                                                                                                                                step={5}
                                                                                                                                                value={app.focusLenMin}
                                                                                                                                                disabled={app.focusRunning}
                                                                                                                                                class={cn(inputCls, focusRing)}
                                                                                                                                                onChange={(e) => {
                                                                                                                                                                const v = e.currentTarget.valueAsNumber
                                                                                                                                                                if (!Number.isFinite(v)) {
                                                                                                                                                                                e.currentTarget.value = String(app.focusLenMin)
                                                                                                                                                                                return
                                                                                                                                                                }
                                                                                                                                                                setCustomFocusMin(v)
                                                                                                                                                                e.currentTarget.value = String(appStore.getState().focusLenMin)
                                                                                                                                                }}
                                                                                                                                />
                                                                                                                                <span>min</span>
                                                                                                                                <span class="text-muted-foreground/50" aria-hidden="true">·</span>
                                                                                                                                <label for="custom-break-min" class="uppercase tracking-[0.1em]">Break</label>
                                                                                                                                <input
                                                                                                                                                id="custom-break-min"
                                                                                                                                                type="number"
                                                                                                                                                min={1}
                                                                                                                                                max={15}
                                                                                                                                                step={1}
                                                                                                                                                value={focusStudio.customBreakMin}
                                                                                                                                                disabled={app.focusRunning}
                                                                                                                                                class={cn(inputCls, focusRing)}
                                                                                                                                                onChange={(e) => {
                                                                                                                                                                const v = e.currentTarget.valueAsNumber
                                                                                                                                                                if (!Number.isFinite(v)) {
                                                                                                                                                                                e.currentTarget.value = String(focusStudio.customBreakMin)
                                                                                                                                                                                return
                                                                                                                                                                }
                                                                                                                                                                setCustomBreakMin(v)
                                                                                                                                                }}
                                                                                                                                />
                                                                                                                                <span>min</span>
                                                                                                                </div>
                                                                                                </Show>
                                                                                </div>
                                                                                <p class="mt-4 text-center text-[12px] text-muted-foreground">
                                                                                                Completed blocks add to today's study hours automatically.
                                                                                </p>
                                                                </GlassCard>

                                                                {/* ================= 2 · Today strip ================= */}
                                                                <div class={cn('grid grid-cols-2 gap-4 lg:grid-cols-4', ANIM)} style="animation-delay: 60ms">
                                                                                <StatTile icon={Clock} label="Focus today" value={String(stats().todayMin)} suffix="min" barPct={null} />
                                                                                <StatTile icon={Target} label="Daily goal" value={`${stats().todayMin} / ${goalMin()}`} suffix="min" barPct={goalPct()} />
                                                                                <StatTile icon={ListChecks} label="Sessions today" value={String(app.focusSessionsToday)} suffix="" barPct={null} />
                                                                                <StatTile icon={Flame} label="Focus streak" value={String(stats().streakDays)} suffix="d" barPct={null} />
                                                                </div>

                                                                {/* ================= 3 · 7-day chart ================= */}
                                                                <GlassCard class={cn('p-4', ANIM)} style="animation-delay: 100ms">
                                                                                <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
                                                                                                <p class="flex items-center gap-2 text-sm font-medium"><Activity class="size-4 text-primary" aria-hidden="true" /> Focus minutes</p>
                                                                                                <span class="tabular text-[12px] text-muted-foreground">{stats().weekMin} min · last 7 days</span>
                                                                                </div>
                                                                                <div class="flex items-end gap-2 sm:gap-3" role="img" aria-label={chartSummary()}>
                                                                                                <For each={stats().series}>
                                                                                                                {(p) => {
                                                                                                                                const h = () => barHeight(p.minutes)
                                                                                                                                return (
                                                                                                                                                <div class="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                                                                                                                                                                <div
                                                                                                                                                                                class="flex h-24 w-full items-end justify-center"
                                                                                                                                                                                title={`${p.label}${p.isToday ? ' (today)' : ''} · ${p.minutes} min`}
                                                                                                                                                                >
                                                                                                                                                                                <div
                                                                                                                                                                                                class={cn('w-full max-w-[26px] rounded-full transition-all', p.isToday ? 'bg-cream' : 'bg-white/25')}
                                                                                                                                                                                                style={`height: ${h()}%`}
                                                                                                                                                                                ></div>
                                                                                                                                                                </div>
                                                                                                                                                                <span class={cn('text-[12px]', p.isToday ? 'text-foreground' : 'text-muted-foreground')}>{p.label}</span>
                                                                                                                                                </div>
                                                                                                                                )
                                                                                                                }}
                                                                                                </For>
                                                                                </div>
                                                                                <Show when={stats().weekMin === 0}>
                                                                                                <p class="mt-3 text-center text-[12px] text-muted-foreground">No focus time this week yet — bars fill in as blocks complete.</p>
                                                                                </Show>
                                                                                <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3 text-[12px] text-muted-foreground">
                                                                                                <span>Avg block <span class="tabular text-foreground">{stats().avgMin}m</span> · completed only</span>
                                                                                                <span>
                                                                                                                <Show when={stats().bestDay} keyed fallback={<>Best day —</>}>
                                                                                                                                {(best) => <>Best day <span class="tabular text-foreground">{best.minutes}m</span> · {best.label}</>}
                                                                                                                </Show>
                                                                                                </span>
                                                                                </div>
                                                                </GlassCard>

                                                                {/* ================= 4 · Session history ================= */}
                                                                <div class={ANIM} style="animation-delay: 140ms">
                                                                                <SessionHistory records={focusStudio.history} />
                                                                </div>
                                                </div>
                                </Show>
                )
}
