// ShortcutsOverlay — the "?" cheat sheet. Ported verbatim from
// src/lib/_legacy/shortcuts-overlay.svelte (chrome rebuild, Phase A).
import { Show, For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { Command, ArrowLeftRight, MousePointerClick, X } from '@/components/icons'

const GROUPS: { title: string; items: { keys: string[]; desc: string }[] }[] = [
        {
                title: 'Navigation',
                items: [
                        { keys: ['1', '…', '6'], desc: 'Jump to tab — Home, Learning, Tests, Notes, Focus, Analytics' },
                        { keys: ['P'], desc: 'Open your profile & settings — same as tapping the avatar' },
                        { keys: ['←', '→'], desc: 'Cycle to previous / next tab' },
                ],
        },
        {
                title: 'Actions',
                items: [
                        { keys: ['Ctrl', 'K'], desc: 'Command palette — search pages, lectures, notes and actions' },
                        { keys: ['N'], desc: 'Toggle the notification center' },
                        { keys: ['?'], desc: 'Toggle this shortcut cheat sheet' },
                        { keys: ['Esc'], desc: 'Close any overlay — dialogs, theater' },
                ],
        },
        {
                title: 'Video theater',
                items: [
                        { keys: ['Space'], desc: 'Play / pause the lecture' },
                        { keys: ['←', '→'], desc: 'Seek back / forward 10 seconds' },
                        { keys: ['F'], desc: 'Toggle fullscreen' },
                        { keys: ['Q'], desc: 'Show / hide the Up Next queue — hidden queue gives the lecture the full stage' },
                        { keys: ['N'], desc: 'Play the next lecture in the chapter' },
                ],
        },
]

export default function ShortcutsOverlay(): JSX.Element {
        return (
                <Show when={app.shortcutsOpen}>
                        <div
                                class="fixed inset-0 z-[110] grid place-items-center bg-black/60 backdrop-blur-sm"
                                onClick={() => appStore.getState().setShortcuts(false)}
                                role="dialog"
                                aria-modal="true"
                                aria-label="Keyboard shortcuts"
                                tabindex="-1"
                        >
                                <div
                                        class="w-[min(560px,92vw)] glass-strong rounded-2xl elev-3 overflow-hidden"
                                        onClick={(e) => e.stopPropagation()}
                                        role="presentation"
                                >
                                        <div class="flex items-center gap-2.5 px-5 h-14 border-b border-border">
                                                <Command class="size-4 text-primary" />
                                                <span class="text-sm font-medium">Keyboard Shortcuts</span>
                                                <button
                                                        onClick={() => appStore.getState().setShortcuts(false)}
                                                        class="ml-auto grid place-items-center size-8 rounded-full bg-white/5 border border-border text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors"
                                                        aria-label="Close shortcuts"
                                                >
                                                        <X class="size-4" />
                                                </button>
                                        </div>

                                        <div class="p-5 space-y-5 max-h-[60vh] overflow-y-auto scroll-thin">
                                                <For each={GROUPS}>
                                                        {(g) => (
                                                                <div>
                                                                        <p class="text-[12px] uppercase tracking-widest text-muted-foreground font-medium mb-2.5">{g.title}</p>
                                                                        <div class="space-y-2">
                                                                                <For each={g.items}>
                                                                                        {(it) => (
                                                                                                <div class="flex items-center gap-3 text-sm">
                                                                                                        <span class="flex items-center gap-1 shrink-0 min-w-[92px]">
                                                                                                                <For each={it.keys}>
                                                                                                                        {(k) => (
                                                                                                                                <kbd class="min-w-6 h-6 grid place-items-center rounded-md bg-white/10 border border-white/15 px-1.5 text-[12px] font-medium text-foreground">
                                                                                                                                        {k}
                                                                                                                                </kbd>
                                                                                                                        )}
                                                                                                                </For>
                                                                                                        </span>
                                                                                                        <span class="text-muted-foreground leading-snug">{it.desc}</span>
                                                                                                </div>
                                                                                        )}
                                                                                </For>
                                                                        </div>
                                                                </div>
                                                        )}
                                                </For>

                                                <div class="flex items-center gap-2 rounded-xl bg-white/5 border border-border p-3">
                                                        <MousePointerClick class="size-4 text-muted-foreground shrink-0" />
                                                        <p class="text-xs text-muted-foreground leading-relaxed">
                                                                Tip: the dashboard can be customized in place — use Customize on the board
                                                                or compose it from the Playground. Shortcuts are disabled while typing.
                                                        </p>
                                                </div>
                                                <div class="flex items-center gap-2 rounded-xl bg-white/5 border border-border p-3">
                                                        <ArrowLeftRight class="size-4 text-muted-foreground shrink-0" />
                                                        <p class="text-xs text-muted-foreground leading-relaxed">
                                                                Press <kbd class="rounded bg-white/10 border border-white/15 px-1.5 py-0.5 text-[12px]">1</kbd>– <kbd class="rounded bg-white/10 border border-white/15 px-1.5 py-0.5 text-[12px]">6</kbd> anywhere
                                                                to fly between sections.
                                                        </p>
                                                </div>
                                        </div>
                                </div>
                        </div>
                </Show>
        )
}
