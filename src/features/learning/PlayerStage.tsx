// ============================================================================
// LEARNING / PlayerStage — the simulated player surface.
// ----------------------------------------------------------------------------
// A monochrome stage (pure-CSS equalizer while playing) + the big
// mm:ss / mm:ss readout + capability-gated transport. This component is
// dumb: it renders what it is given and calls back — the parent
// (LectureDetail) owns the PlayerController session.
//
// Capability degradation (never dead buttons):
//   playbackControl → play/pause + rate segmented
//   seek            → seek bar + −10s/+10s skips
//   neither         → view-only notice + a NON-interactive progress readout
// ============================================================================
import { For, Show } from 'solid-js'
import { Portal } from '@solidjs/web'
import type { JSX } from '@solidjs/web'
import { Pause, Play } from '@/components/icons'
import type { PlayerTransportState, ProviderCapabilities } from '@/api/contracts/entities'
import { cn } from '@/lib/utils'
import { fmtClock } from '@/services/learning'

interface PlayerStageProps {
        caps: ProviderCapabilities
        positionSec: number
        state: PlayerTransportState
        rate: number
        durationSec: number
        onPlay: () => void
        onPause: () => void
        onSeek: (sec: number) => void
        onRate: (r: number) => void
}

// PORT-NOTE: `positionSec` / `state` / `rate` stream in from the player
// session every tick — they are read as reactive `props.*` accessors (never
// destructured) so the stage stays live.
export default function PlayerStage(props: PlayerStageProps): JSX.Element {
        const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40'
        const RATES = [1, 1.25, 1.5]
        const BARS = Array.from({ length: 26 }, (_, i) => -((i * 137) % 920))

        const playing = () => props.state === 'playing'
        const pct = () => (props.durationSec > 0 ? Math.min(100, Math.floor((props.positionSec / props.durationSec) * 100)) : 0)
        const stateLabel = () =>
                props.state === 'ready'
                        ? 'Ready'
                        : props.state === 'playing'
                                ? 'Playing'
                                : props.state === 'paused'
                                        ? 'Paused'
                                        : props.state === 'ended'
                                                ? 'Ended'
                                                : props.state === 'error'
                                                        ? 'Error'
                                                        : 'Idle'

        function back10() {
                props.onSeek(Math.max(0, Math.floor(props.positionSec) - 10))
        }
        function fwd10() {
                props.onSeek(Math.min(Math.floor(props.durationSec), Math.floor(props.positionSec) + 10))
        }

        return (
                <div class="flex flex-col gap-3 min-w-0">
                        {/* Stage: monochrome surface; the equalizer only animates while playing. */}
                        <div
                                class={cn(
                                        'stage relative w-full aspect-video max-h-[300px] sm:max-h-[360px] overflow-hidden rounded-xl bg-[oklch(0.07_0_0)] ring-1 ring-white/[0.07]',
                                        playing() && 'playing'
                                )}
                        >
                                <div class="eq" aria-hidden="true">
                                        <For each={BARS}>
                                                {(d) => <span class="eq-bar" style={`--d: ${d}ms`}></span>}
                                        </For>
                                </div>
                                <Show when={playing()}>
                                        <span class="absolute top-3 right-3 size-2 rounded-full bg-white live-dot" aria-hidden="true"></span>
                                </Show>
                                <div class="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-6 text-center">
                                        <p class="text-[12px] uppercase tracking-[0.2em] text-white/55">{stateLabel()}</p>
                                        <p class="text-2xl sm:text-3xl font-light tabular tracking-tight text-white">
                                                {fmtClock(props.positionSec)}
                                                <span class="text-white/40"> / {fmtClock(props.durationSec)}</span>
                                        </p>
                                </div>
                        </div>

                        <Show when={props.caps.seek}>
                                {/* Interactive seek bar — the only pointer/keyboard scrubbing surface. */}
                                <div class="flex items-center gap-3">
                                        <span class="w-[38px] shrink-0 text-right text-[12px] tabular text-muted-foreground">{fmtClock(props.positionSec)}</span>
                                        <input
                                                type="range"
                                                min={0}
                                                max={Math.max(1, Math.floor(props.durationSec))}
                                                step={1}
                                                value={Math.min(Math.floor(props.durationSec), Math.max(0, Math.floor(props.positionSec)))}
                                                onInput={(e) => props.onSeek(Number(e.currentTarget.value))}
                                                aria-label="Seek position"
                                                class="seek min-w-0 flex-1"
                                                style={`--pct: ${pct()}%`}
                                        />
                                        <span class="w-[38px] shrink-0 text-[12px] tabular text-muted-foreground">{fmtClock(props.durationSec)}</span>
                                </div>
                        </Show>

                        <Show
                                when={props.caps.playbackControl}
                                fallback={
                                        /* View-only surface: honest notice + non-interactive readout, no dead buttons. */
                                        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl bg-white/[0.03] ring-1 ring-white/[0.06] px-3.5 py-2.5">
                                                <p class="text-[12px] leading-relaxed text-muted-foreground">
                                                        View-only — this provider doesn't support transport control.
                                                </p>
                                                <div class="flex items-center gap-2" aria-hidden="true">
                                                        <div class="h-1 w-24 overflow-hidden rounded-full bg-white/10">
                                                                <div class="h-full rounded-full bg-white/70 transition-[width] duration-500" style={`width: ${pct()}%`}></div>
                                                        </div>
                                                        <span class="text-[12px] tabular text-muted-foreground">{pct()}%</span>
                                                </div>
                                        </div>
                                }
                        >
                                <div class="flex flex-wrap items-center gap-2">
                                        <button
                                                type="button"
                                                onClick={() => (playing() ? props.onPause() : props.onPlay())}
                                                class={cn(
                                                        'flex items-center gap-1.5 rounded-full bg-cream text-cream-foreground px-4 py-1.5 text-xs font-medium transition-opacity hover:opacity-90',
                                                        focusRing,
                                                )}
                                        >
                                                <Show when={playing()} fallback={<Play class="size-3.5 fill-current" aria-hidden="true" />}>
                                                        <Pause class="size-3.5 fill-current" aria-hidden="true" />
                                                </Show>
                                                {playing() ? 'Pause' : props.state === 'ended' ? 'Replay' : props.positionSec > 0 ? 'Resume' : 'Play'}
                                        </button>
                                        <Show when={props.caps.seek}>
                                                <button type="button" onClick={back10} class={cn('rounded-full bg-white/[0.06] ring-1 ring-white/10 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.12] hover:text-foreground', focusRing)}>
                                                        −10s
                                                </button>
                                                <button type="button" onClick={fwd10} class={cn('rounded-full bg-white/[0.06] ring-1 ring-white/10 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.12] hover:text-foreground', focusRing)}>
                                                        +10s
                                                </button>
                                        </Show>
                                        <div
                                                class="ml-auto flex items-center gap-0.5 rounded-full bg-white/[0.05] border border-border p-1"
                                                role="group"
                                                aria-label="Playback rate"
                                        >
                                                <For each={RATES}>
                                                        {(r) => (
                                                                <button
                                                                        type="button"
                                                                        onClick={() => props.onRate(r)}
                                                                        aria-pressed={props.rate === r ? 'true' : 'false'}
                                                                        class={cn(
                                                                                'rounded-full px-2.5 py-1 text-[12px] font-medium tabular transition-all',
                                                                                focusRing,
                                                                                props.rate === r
                                                                                        ? 'bg-cream text-cream-foreground'
                                                                                        : 'text-muted-foreground hover:text-foreground',
                                                                        )}
                                                                >
                                                                        {r}×
                                                                </button>
                                                        )}
                                                </For>
                                        </div>
                                </div>
                        </Show>

                        {/* PORT-NOTE: the Svelte <style> block moves here verbatim, mounted into
                                        <head> (Svelte scoped it to the component; the .eq/.eq-bar/.stage/.seek
                                        names are unique to this surface, so the unscoped rules stay 1:1). */}
                        <Portal mount={document.head}>
                                <style>{`/* Simulated stage: a quiet monochrome equalizer. Bars sit low while the
                                   surface is idle/paused and breathe only while playing — pure CSS, no
                                   images, no color. Motion-reduced collapses it app-wide via .motion-reduced. */
                                .eq {
                                        position: absolute;
                                        inset: 0;
                                        display: flex;
                                        align-items: center;
                                        justify-content: center;
                                        gap: 3px;
                                        padding: 0 14%;
                                }
                                .eq-bar {
                                        width: 4px;
                                        border-radius: 999px;
                                        background: oklch(1 0 0 / 0.16);
                                        height: 14%;
                                }
                                .stage.playing .eq-bar {
                                        background: oklch(1 0 0 / 0.5);
                                        animation: eq-breathe 1.08s ease-in-out infinite alternate;
                                        animation-delay: var(--d, 0ms);
                                }
                                @keyframes eq-breathe {
                                        from {
                                                height: 12%;
                                        }
                                        to {
                                                height: 76%;
                                        }
                                }

                                /* Seek slider — monochrome, keyboard-operable for free (native input). */
                                .seek {
                                        -webkit-appearance: none;
                                        appearance: none;
                                        height: 22px;
                                        background: transparent;
                                        cursor: pointer;
                                }
                                .seek::-webkit-slider-runnable-track {
                                        height: 4px;
                                        border-radius: 999px;
                                        background: linear-gradient(
                                                to right,
                                                oklch(1 0 0) var(--pct, 0%),
                                                oklch(1 0 0 / 0.14) var(--pct, 0%)
                                        );
                                }
                                .seek::-webkit-slider-thumb {
                                        -webkit-appearance: none;
                                        width: 14px;
                                        height: 14px;
                                        margin-top: -5px;
                                        border-radius: 999px;
                                        background: oklch(1 0 0);
                                        box-shadow: 0 1px 4px oklch(0 0 0 / 0.5);
                                }
                                .seek::-moz-range-track {
                                        height: 4px;
                                        border-radius: 999px;
                                        background: oklch(1 0 0 / 0.14);
                                }
                                .seek::-moz-range-progress {
                                        height: 4px;
                                        border-radius: 999px;
                                        background: oklch(1 0 0);
                                }
                                .seek::-moz-range-thumb {
                                        width: 14px;
                                        height: 14px;
                                        border: none;
                                        border-radius: 999px;
                                        background: oklch(1 0 0);
                                }`}</style>
                        </Portal>
                </div>
        )
}
