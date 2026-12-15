import { createEffect, createSignal, For, Show, untrack } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { toast } from '@/lib/toast'
import Header from './Header'
import { cn } from '@/lib/utils'
import { Flame, Pencil } from '@/components/icons'

const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
// Monday-based index of today — highlights the live column in the strip
const todayIdx = (new Date().getDay() + 6) % 7

export default function WidgetStreak(): JSX.Element {
        const [editing, setEditing] = createSignal(false)
        const [draft, setDraft] = createSignal<boolean[]>(untrack(() => [...app.streakWeek]))

        // Re-sync the draft when the stored week changes underneath (only while the
        // editor is closed — an unrelated store emit must not wipe in-progress taps)
        // PORT-NOTE: Solid 2.0's createEffect takes a (compute, effect) pair — the
        // compute tracks, the effect arm runs the write.
        createEffect(
                // PORT-NOTE (Solid 2.0-rc diagnostics): the spread lives in the COMPUTE
                // so the length + index reads are tracked; the apply then copies a
                // plain array (no untracked store reads — STRICT_READ_UNTRACKED).
                () => ({ week: [...app.streakWeek], editing: editing() }),
                (v) => {
                        if (!v.editing) setDraft([...v.week])
                }
        )

        // PORT-NOTE: svelte-sonner's toast.success → toast(msg, { description }).
        function save() {
                app.setStreakWeek(draft())
                setEditing(false)
                toast('Study week updated', {
                        description: `${draft().filter(Boolean).length} study day${draft().filter(Boolean).length === 1 ? '' : 's'} per week.`,
                })
        }

        return (
                <Show
                        when={editing()}
                        fallback={
                                <div class="flex flex-col h-full">
                                        <Header
                                                title="Streak"
                                                full
                                                icon={<Flame class="size-3.5" aria-hidden="true" />}
                                                action={
                                                        <button
                                                                onClick={(e) => {
                                                                        e.stopPropagation()
                                                                        setDraft([...app.streakWeek])
                                                                        setEditing(true)
                                                                }}
                                                                class="grid place-items-center size-5 rounded-full bg-white/5 text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors"
                                                                aria-label="Edit study days"
                                                        >
                                                                <Pencil class="size-2.5" aria-hidden="true" />
                                                        </button>
                                                }
                                        />
                                        <div class="flex items-center gap-3 mt-1">
                                                <span class="text-[28px] font-light tracking-tight tabular leading-none">{app.streak}</span>
                                                <span class="text-xs text-muted-foreground leading-tight">
                                                        days
                                                        <br />
                                                        in a row
                                                </span>
                                        </div>
                                        <div class="grid grid-cols-7 gap-1.5 mt-auto">
                                                <For each={days}>
                                                        {(d, i) => (
                                                                <div class="flex flex-col items-center gap-1">
                                                                        <span
                                                                                class={cn(
                                                                                        'size-5 rounded-md transition-colors',
                                                                                        app.streakWeek[i()] ? 'bg-primary' : 'bg-white/10',
                                                                                        i() === todayIdx && 'ring-1 ring-white/50 ring-offset-1 ring-offset-background'
                                                                                )}
                                                                        ></span>
                                                                        <span class="text-[12px] text-muted-foreground">{d}</span>
                                                                </div>
                                                        )}
                                                </For>
                                        </div>
                                </div>
                        }
                >
                        <div class="flex flex-col h-full px-1">
                                <p class="text-[12px] uppercase tracking-[0.1em] font-medium text-muted-foreground flex items-center gap-1.5">
                                        <Flame class="size-3.5" aria-hidden="true" /> Edit study days
                                </p>
                                <p class="text-[12px] text-muted-foreground mt-1">Tap the days you usually study.</p>
                                <div class="flex-1 grid grid-cols-7 gap-1 content-center">
                                        <For each={days}>
                                                {(d, i) => (
                                                        <button
                                                                onClick={() => {
                                                                        setDraft(draft().map((v, j) => (j === i() ? !v : v)))
                                                                }}
                                                                class={cn(
                                                                        'flex flex-col items-center gap-1 rounded-lg py-1.5 transition-colors',
                                                                        draft()[i()] ? 'bg-white/10' : 'bg-white/[0.03] hover:bg-white/[0.07]'
                                                                )}
                                                                aria-pressed={draft()[i()] ? 'true' : 'false'}
                                                                aria-label={d}
                                                        >
                                                                <span
                                                                        class={cn(
                                                                                'size-5 rounded-md transition-colors',
                                                                                draft()[i()] ? 'bg-primary' : 'bg-white/[0.14]'
                                                                        )}
                                                                ></span>
                                                                <span class="text-[12px] text-muted-foreground">{d}</span>
                                                        </button>
                                                )}
                                        </For>
                                </div>
                                <div class="flex items-center gap-1.5">
                                        <button onClick={save} class="flex-1 rounded-full bg-white text-black py-1.5 text-[12px] font-medium">Save</button>
                                        <button onClick={() => setEditing(false)} class="flex-1 rounded-full bg-white/[0.07] py-1.5 text-[12px] text-muted-foreground hover:text-foreground">Cancel</button>
                                </div>
                        </div>
                </Show>
        )
}
