// ============================================================================
// CommandPalette — global search + actions (master-spec §15).
// ============================================================================
// Ctrl/Cmd+K (layout shortcut) or the TopNav search button opens it. Four
// sources, one ranked list:
//   Actions  — app verbs (start focus, new note, ask a doubt, …)
//   Pages    — the declarative navigation definitions (navigation.json)
//   Lectures — the live store catalog (opens the video theater directly)
//   Notes    — the live notes store (jumps to Notes)
//
// Keyboard-first (↑/↓/↵/Esc), ARIA combobox+listbox pattern, and it closes
// (never navigates) on backdrop click / Escape. Runs through app.setTab /
// appStore actions so the URL mirror and toasts behave exactly like the
// rest of the app.
// ============================================================================
import { createEffect, createMemo, createSignal, For, Show } from 'solid-js'
import type { Component } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { palette, closePalette } from '@/state/palette-state.solid'
import { appStore } from '@/state/store'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import type { TabId } from '@/state/store'
import {
        Search, Timer, Pencil, MessageCircle, LibraryBig, FlaskConical, SlidersHorizontal,
        Package, House, GraduationCap, ClipboardList, NotebookPen, ChartLine, ListChecks,
        MessagesSquare, UserRound, Play, FileText, CornerDownLeft,
        History, CheckCheck, Accessibility,
} from '@/components/icons'
import type { LucideIconProps } from '@/components/icons'
import navigationJson from '@/data/definitions/navigation.json'

// PORT-NOTE: the original typed icon slots with `IconComponent` from
// '@/lib/icon-type'. Under strictFunctionTypes the vendored lucide components
// (props: LucideIconProps) do not assign to that wider Component<IconProps>
// (its aria-hidden accepts boolean), so this alias keeps the registry's own
// component type until the shared type is reconciled.
type IconComponent = Component<LucideIconProps>

interface PaletteItem {
        id: string
        group: 'Actions' | 'Pages' | 'Lectures' | 'Notes'
        icon: IconComponent
        label: string
        sublabel: string
        hint?: string
        run: () => void
}

// Icon names referenced by navigation.json → lucide components (closed map —
// definitions stay icon-agnostic).
const NAV_ICONS: Record<string, IconComponent> = {
        House, GraduationCap, LibraryBig, ClipboardList, NotebookPen, Timer,
        ChartLine, ListChecks, MessagesSquare, FlaskConical, UserRound,
}

// The tab id behind each navigation destination (route → setTab for the URL
// mirror to stay in sync; unknown destinations are not reachable this way).
const DEST_TABS: Record<string, TabId> = {
        home: 'home', learning: 'learning', tests: 'tests',
        notes: 'notes', focus: 'focus', analytics: 'analytics', syllabus: 'syllabus',
        doubts: 'doubts', playground: 'playground', profile: 'profile',
}

// --- Source builders -------------------------------------------------------------

function buildActions(): PaletteItem[] {
        const mk = (
                id: string, icon: IconComponent, label: string, sublabel: string, hint: string | undefined, run: () => void,
        ): PaletteItem => ({ id, group: 'Actions', icon, label, sublabel, hint, run })
        return [
                // State is read INSIDE each run() so verbs always act on the
                // freshest store snapshot (the list itself is built per open/query).
                mk('a-continue', History, 'Continue learning', 'Resume your most recent lecture in the theater', undefined, () => {
                        const s = appStore.getState()
                        const inProgress = s.videos
                                .map((v) => ({ id: v.id, p: s.videoProgress[v.id] }))
                                .filter((x) => x.p && !x.p.completed && x.p.fraction > 0.02)
                                .sort((a, b) => b.p!.fraction - a.p!.fraction)[0]
                        if (inProgress) {
                                s.openTheater(inProgress.id)
                        } else {
                                s.setTab('learning')
                                toast('Nothing in progress', { description: 'Pick a lecture to start from the beginning.' })
                        }
                }),
                mk('a-focus', Timer, 'Start a focus session', 'Focus Studio · timer, modes, history', '5', () => appStore.getState().setTab('focus')),
                mk('a-note', Pencil, 'New note', 'Create a fresh note and start writing', 'N', () => {
                        const s = appStore.getState()
                        s.addNote({ title: 'Untitled note', subject: s.subjects[0]?.name ?? 'General', content: '', tags: [] })
                        s.setTab('notes')
                        // PORT-NOTE: svelte-sonner's toast.success maps to plain toast() —
                        // the ported toast module has one call shape, toast(msg, { description }).
                        toast('Note created — start writing')
                }),
                mk('a-doubt', MessageCircle, 'Ask a doubt', 'Post to the doubt forum', undefined, () => appStore.getState().setTab('doubts')),
                mk('a-library', LibraryBig, 'Browse lectures', 'Learning · lectures, live classes and courses', '2', () => appStore.getState().setTab('learning')),
                mk('a-notifications', CheckCheck, 'Mark notifications read', 'Clear the unread badge in one go', undefined, () => {
                        appStore.getState().markAllNotificationsRead()
                        toast('All notifications marked read')
                }),
                mk('a-motion', Accessibility, 'Toggle reduced motion', 'Accessibility · calmer transitions everywhere', undefined, () => {
                        const s = appStore.getState()
                        const next = !s.reduceMotion
                        s.setReduceMotion(next)
                        toast(next ? 'Reduced motion on' : 'Reduced motion off', {
                                description: next ? 'Entrances and transitions are minimized.' : 'Full motion restored.',
                        })
                }),
                mk('a-customize', SlidersHorizontal, 'Customize dashboard', 'Rearrange, resize or hide widgets', undefined, () => appStore.getState().setTab('playground')),
                mk('a-packages', Package, 'Manage packages', 'Settings · enable, disable and update packages', undefined, () => {
                        const s = appStore.getState()
                        s.jumpToSettings()
                        s.setTab('profile')
                }),
                mk('a-playground', FlaskConical, 'Open Playground', 'Compose your dashboard on the canvas', undefined, () => appStore.getState().setTab('playground')),
        ]
}

function buildPages(): PaletteItem[] {
        return (navigationJson.destinations as Array<{
                id: string; label: string; icon: string; description: string; shortcut?: string
        }>).map((d) => ({
                id: `p-${d.id}`,
                group: 'Pages' as const,
                icon: NAV_ICONS[d.icon] ?? House,
                label: d.label,
                sublabel: d.description,
                hint: d.shortcut,
                run: () => appStore.getState().setTab(DEST_TABS[d.id] ?? 'home'),
        }))
}

function buildLectures(): PaletteItem[] {
        const s = appStore.getState()
        const subjectName = new Map(s.subjects.map((sub) => [sub.id, sub.name]))
        return s.videos.slice(0, 400).map((v) => ({
                id: `l-${v.id}`,
                group: 'Lectures' as const,
                icon: Play,
                label: v.title,
                sublabel: `${subjectName.get(v.subjectId) ?? v.subjectId} · ${v.instructor} · ${Math.round(v.durationSec / 60)} min`,
                hint: undefined,
                run: () => appStore.getState().openTheater(v.id),
        }))
}

function buildNotes(): PaletteItem[] {
        const s = appStore.getState()
        return s.notes.slice(0, 400).map((n) => ({
                id: `n-${n.id}`,
                group: 'Notes' as const,
                icon: FileText,
                label: n.title,
                sublabel: `${n.subject}${n.tags.length ? ' · ' + n.tags.join(', ') : ''}`,
                hint: undefined,
                run: () => appStore.getState().setTab('notes'),
        }))
}

// --- Ranking + grouping --------------------------------------------------------------

/** 0 = label startsWith · 1 = label includes · 2 = sublabel includes · null = no match. */
function rank(item: PaletteItem, q: string): number | null {
        const label = item.label.toLowerCase()
        const sub = item.sublabel.toLowerCase()
        if (label.startsWith(q)) return 0
        if (label.includes(q)) return 1
        if (sub.includes(q)) return 2
        return null
}

const GROUP_ORDER: PaletteItem['group'][] = ['Actions', 'Pages', 'Lectures', 'Notes']
const GROUP_CAPS: Record<PaletteItem['group'], number> = { Actions: 6, Pages: 7, Lectures: 6, Notes: 5 }

export default function CommandPalette(): JSX.Element {
        const [query, setQuery] = createSignal('')
        const [activeIdx, setActiveIdx] = createSignal(0)
        let inputRef: HTMLInputElement | undefined

        const items = createMemo<PaletteItem[]>(() => {
                const q = query().trim().toLowerCase()
                const pools: PaletteItem[] = []
                if (q === '') {
                        pools.push(...buildActions(), ...buildPages())
                } else {
                        const all = [...buildActions(), ...buildPages(), ...buildLectures(), ...buildNotes()]
                                .map((item) => ({ item, score: rank(item, q) }))
                                .filter((x): x is { item: PaletteItem; score: number } => x.score !== null)
                                .sort((a, b) => a.score - b.score)
                                .map((x) => x.item)
                        pools.push(...all)
                }
                // Regroup in canonical order with per-group caps.
                const out: PaletteItem[] = []
                for (const group of GROUP_ORDER) {
                        const members = pools.filter((i) => i.group === group).slice(0, GROUP_CAPS[group])
                        out.push(...members)
                }
                return out
        })

        // Reset the cursor whenever the result set changes shape.
        createEffect(
                () => query(),
                () => {
                        setActiveIdx(0)
                },
        )

        // Keep the active option in view during keyboard travel.
        createEffect(
                () => (palette.open ? items()[activeIdx()]?.id : undefined),
                (id) => {
                        if (!id) return
                        document.getElementById(`palette-opt-${id}`)?.scrollIntoView({ block: 'nearest' })
                },
        )

        // Autofocus the input each time the palette opens.
        createEffect(
                () => palette.open,
                (open) => {
                        if (open) {
                                setQuery('')
                                requestAnimationFrame(() => inputRef?.focus())
                        }
                },
        )

        function run(item: PaletteItem | undefined): void {
                if (!item) return
                closePalette()
                item.run()
        }

        function onKeydown(e: KeyboardEvent): void {
                if (e.key === 'Escape') {
                        e.preventDefault()
                        closePalette()
                        return
                }
                if (e.key === 'ArrowDown') {
                        e.preventDefault()
                        setActiveIdx(Math.min(activeIdx() + 1, items().length - 1))
                        return
                }
                if (e.key === 'ArrowUp') {
                        e.preventDefault()
                        setActiveIdx(Math.max(activeIdx() - 1, 0))
                        return
                }
                if (e.key === 'Enter') {
                        e.preventDefault()
                        run(items()[activeIdx()])
                }
        }

        const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40'

        return (
                <Show when={palette.open}>
                        <div
                                class="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm"
                                onClick={() => closePalette()}
                                role="dialog"
                                aria-modal="true"
                                aria-label="Command palette"
                                tabindex="-1"
                        >
                                <div
                                        class="absolute left-1/2 top-[9vh] -translate-x-1/2 w-[min(660px,93vw)] glass-strong rounded-2xl elev-3 overflow-hidden animate-[fadeUp_0.18s_ease]"
                                        onClick={(e) => e.stopPropagation()}
                                        onKeyDown={onKeydown}
                                >
                                        {/* Input row */}
                                        <div class="flex items-center gap-3 px-4 h-[54px] border-b border-border">
                                                <Search class="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                                                <input
                                                        ref={(el) => (inputRef = el)}
                                                        value={query()}
                                                        onInput={(e) => setQuery(e.currentTarget.value)}
                                                        class="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/60 outline-none min-w-0"
                                                        placeholder="Search pages, lectures, notes or type a command…"
                                                        aria-label="Search Delta"
                                                        role="combobox"
                                                        aria-expanded="true"
                                                        aria-controls="palette-results"
                                                        aria-activedescendant={items()[activeIdx()] ? `palette-opt-${items()[activeIdx()]!.id}` : undefined}
                                                        autocomplete="off"
                                                        spellcheck="false"
                                                />
                                                <kbd class="hidden sm:block rounded-md bg-white/10 border border-white/15 px-1.5 py-0.5 text-[12px] font-medium text-muted-foreground">
                                                        Esc
                                                </kbd>
                                        </div>

                                        {/* Results */}
                                        <div id="palette-results" class="max-h-[54vh] overflow-y-auto scroll-thin p-2" role="listbox" aria-label="Results">
                                                {items().length === 0 ? (
                                                        <div class="px-4 py-10 text-center">
                                                                <p class="text-sm text-muted-foreground">No matches for “{query().trim()}”</p>
                                                                <p class="mt-1 text-[12px] text-muted-foreground/70">Try a subject, a lecture name, or “focus”.</p>
                                                        </div>
                                                ) : (
                                                        <For each={GROUP_ORDER}>
                                                                {(group) => {
                                                                        // PORT-NOTE: accessor (not a plain const) — the GROUP_ORDER loop
                                                                        // itself is static, so `members` must re-read `items()` reactively.
                                                                        const members = () => items().filter((i) => i.group === group)
                                                                        return (
                                                                                <Show when={members().length > 0}>
                                                                                        <p class="px-3 pt-2.5 pb-1 text-[12px] uppercase tracking-[0.14em] text-muted-foreground/70 font-medium">
                                                                                                {group}
                                                                                        </p>
                                                                                        <For each={members()}>
                                                                                                {(item) => {
                                                                                                        const flatIdx = () => items().indexOf(item)
                                                                                                        return (
                                                                                                                <button
                                                                                                                        id={`palette-opt-${item.id}`}
                                                                                                                        type="button"
                                                                                                                        role="option"
                                                                                                                        aria-selected={flatIdx() === activeIdx() ? 'true' : 'false'}
                                                                                                                        onClick={() => run(item)}
                                                                                                                        onMouseMove={() => { setActiveIdx(flatIdx()) }}
                                                                                                                        class={cn(
                                                                                                                                'w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                                                                                                                                flatIdx() === activeIdx() ? 'bg-white/10' : 'hover:bg-white/[0.06]',
                                                                                                                                focusRing,
                                                                                                                        )}
                                                                                                                >
                                                                                                                        <span class="grid place-items-center size-8 rounded-lg bg-white/[0.06] ring-1 ring-white/[0.08] text-foreground/85 shrink-0">
                                                                                                                                <item.icon class="size-4" aria-hidden="true" />
                                                                                                                        </span>
                                                                                                                        <span class="flex-1 min-w-0">
                                                                                                                                <span class="block text-[13px] font-medium text-foreground truncate">{item.label}</span>
                                                                                                                                <span class="block text-[12px] text-muted-foreground truncate">{item.sublabel}</span>
                                                                                                                        </span>
                                                                                                                        {item.hint ? (
                                                                                                                                <kbd class="rounded-md bg-white/10 border border-white/15 px-1.5 py-0.5 text-[12px] font-medium text-muted-foreground shrink-0">
                                                                                                                                        {item.hint}
                                                                                                                                </kbd>
                                                                                                                        ) : flatIdx() === activeIdx() ? (
                                                                                                                                <CornerDownLeft class="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                                                                                                                        ) : null}
                                                                                                                </button>
                                                                                                        )
                                                                                                }}
                                                                                        </For>
                                                                                </Show>
                                                                        )
                                                                }}
                                                        </For>
                                                )}
                                        </div>

                                        {/* Footer */}
                                        <div class="flex items-center gap-4 px-4 h-10 border-t border-border text-[12px] text-muted-foreground/80 select-none">
                                                <span class="flex items-center gap-1.5"><kbd class="rounded bg-white/10 border border-white/15 px-1 py-0.5">↑</kbd><kbd class="rounded bg-white/10 border border-white/15 px-1 py-0.5">↓</kbd> navigate</span>
                                                <span class="flex items-center gap-1.5"><kbd class="rounded bg-white/10 border border-white/15 px-1 py-0.5">↵</kbd> open</span>
                                                <span class="flex items-center gap-1.5"><kbd class="rounded bg-white/10 border border-white/15 px-1 py-0.5">Esc</kbd> close</span>
                                                <span class="ml-auto font-medium tracking-tight">Delta command palette</span>
                                        </div>
                                </div>
                        </div>
                </Show>
        )
}
