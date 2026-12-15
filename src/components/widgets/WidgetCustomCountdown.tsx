import { createEffect, createMemo, createSignal, Show, untrack } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import Header from './Header'
import { CalendarClock, Pencil } from '@/components/icons'

export default function WidgetCustomCountdown(): JSX.Element {
        const date = createMemo(() => app.customCountdownDate)
        const label = createMemo(() => app.countdownLabel)
        const [editing, setEditing] = createSignal(false)
        const [draftLabel, setDraftLabel] = createSignal(untrack(() => app.countdownLabel))
        const [draftDate, setDraftDate] = createSignal(untrack(() => app.customCountdownDate))
        const days = createMemo(() => {
                const ts = new Date(date()).getTime()
                return Number.isFinite(ts) ? Math.max(0, Math.ceil((ts - Date.now()) / 86400000)) : 0
        })
        const dateLabel = createMemo(() => {
                const d = new Date(date())
                return Number.isFinite(d.getTime())
                        ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                        : 'No date set'
        })
        // Validation (spec: reject empty/incorrect input) — a past date can't be saved
        const pastDate = createMemo(() => !!draftDate() && new Date(`${draftDate()}T23:59:59`).getTime() < Date.now())

        // Re-sync the drafts when the store changes underneath (only while closed —
        // adjust-during-render parity with the legacy re-sync).
        createEffect(
                () => ({ l: app.countdownLabel, dt: app.customCountdownDate, editing: editing() }),
                (v) => {
                        if (!v.editing) {
                                setDraftLabel(v.l)
                                setDraftDate(v.dt)
                        }
                },
        )

        function save() {
                if (pastDate() || !draftDate()) return // block invalid saves
                app.setCountdown(draftLabel().trim() || 'Exam Day', draftDate() || date())
                setEditing(false)
        }

        // Legacy autoFocus on the label input — done imperatively so the
        // a11y_autofocus warning stays out of the build.
        // PORT-NOTE: bind:this → ref capture; the focus effect tracks `editing`.
        let labelInput: HTMLInputElement | undefined
        createEffect(
                () => editing(),
                (isEditing) => {
                        if (isEditing) labelInput?.focus()
                },
        )

        return (
                <div class="flex flex-col h-full items-center justify-center text-center">
                        <Show
                                when={editing()}
                                fallback={
                                        <>
                                                <Header
                                                        title={label() || 'Exam Day'}
                                                        full
                                                        icon={<CalendarClock class="size-3.5" aria-hidden="true" />}
                                                        action={
                                                                <button
                                                                        onClick={(e) => {
                                                                                e.stopPropagation()
                                                                                setEditing(true)
                                                                        }}
                                                                        class="grid place-items-center size-5 rounded-full bg-white/5 text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors"
                                                                        aria-label="Edit countdown"
                                                                >
                                                                        <Pencil class="size-2.5" aria-hidden="true" />
                                                                </button>
                                                        }
                                                />
                                                <span class="text-5xl font-extralight tabular text-primary my-2">{days()}</span>
                                                <span class="text-xs text-muted-foreground">days remaining</span>
                                                <span class="text-[12px] text-muted-foreground mt-1">
                                                        {dateLabel()}
                                                </span>
                                        </>
                                }
                        >
                                <div class="flex flex-col items-center gap-2 w-full px-2">
                                        <input
                                                ref={(el) => (labelInput = el)}
                                                value={draftLabel()}
                                                onInput={(e) => setDraftLabel(e.currentTarget.value)}
                                                aria-label="Countdown label"
                                                class="w-full rounded-lg bg-white/5 px-2 py-1.5 text-xs text-center outline-none focus:bg-white/[0.08]"
                                                placeholder="Label"
                                        />
                                        <input
                                                type="date"
                                                value={draftDate()}
                                                onInput={(e) => setDraftDate(e.currentTarget.value)}
                                                aria-label="Countdown date"
                                                class="w-full rounded-lg bg-white/5 px-2 py-1.5 text-xs text-center outline-none focus:bg-white/[0.08] [color-scheme:dark]"
                                        />
                                        <Show
                                                when={pastDate()}
                                                fallback={
                                                        <Show when={!draftDate()}>
                                                                <p class="text-[12px] text-muted-foreground">Choose a date to count down to</p>
                                                        </Show>
                                                }
                                        >
                                                <p class="text-[12px] text-red-400/90" role="alert">Pick a future date</p>
                                        </Show>
                                        <div class="flex items-center gap-1.5">
                                                <button onClick={save} disabled={pastDate() || !draftDate()} class="rounded-full bg-white text-black px-3 py-1 text-[12px] font-medium disabled:opacity-40 disabled:cursor-not-allowed">Save</button>
                                                <button onClick={() => setEditing(false)} class="rounded-full bg-white/[0.07] px-3 py-1 text-[12px] text-muted-foreground hover:text-foreground">Cancel</button>
                                        </div>
                                </div>
                        </Show>
                </div>
        )
}
