// ============================================================================
// /notes — the study notebook (Phase B, rebuild #1 per the user's order).
// Legacy reference: src/lib/_legacy/pages/notes.svelte (ported faithfully),
// spec: src/lib/pages/notes/CONTRACT.md + UI-BRIEF.md.
// ============================================================================
// REBUILD DECISIONS (all from the brief, not invented):
// - Phone (<lg) is single-pane: the list fills the pane; opening a note
//   slides the editor over it full-screen with a back chevron (legacy
//   squeezed a 320px list + ~50px editor sliver into 390px — unusable).
// - The row pin affordance is ALWAYS visible below lg (hover-reveal is
//   unusable on touch); hover-reveal survives on desktop.
// - Delete asks for confirmation (role=dialog, aria-modal) — legacy deleted
//   on first click with no undo; the contract demands a confirm state.
// - Creating a note focuses the title input and opens the editor on phone.
// ============================================================================
import { createEffect, createMemo, createSignal, For, Show, untrack } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { toast } from '@/lib/toast'
import {
        Plus, Tag, Trash2, Save, StickyNote, Check, FileText, Copy, Download, Pin, PinOff, ChevronLeft,
} from '@/components/icons'
import { GlassCard, Pill, EmptyState, SearchInput, IconButton } from '@/components/ui'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { cn } from '@/lib/utils'

export default function Notes(): JSX.Element {
        const subjectNames = createMemo(() => {
                const names = app.subjects.map((s) => s.name)
                return names.length > 0 ? names : ['General']
        })
        const subjectFilters = createMemo(() => ['All', ...subjectNames()])
        const [subjectFilter, setSubjectFilter] = createSignal('All')
        const [query, setQuery] = createSignal('')
        // One-shot init snapshot (legacy useState initializer) — untrack marks
        // the deliberate non-reactive read of the store (STRICT_READ_UNTRACKED).
        const [activeId, setActiveId] = createSignal<string | null>(untrack(() => app.notes[0]?.id ?? null))
        const [draft, setDraft] = createSignal({
                title: '',
                subject: untrack(() => app.subjects[0]?.name ?? 'General'),
                content: '',
                tags: '',
        })
        const [savedFlash, setSavedFlash] = createSignal(false)
        // phone single-pane state + the delete-confirm dialog
        const [editorOpen, setEditorOpen] = createSignal(false) // phone only: editor layer over the list
        const [confirmDelete, setConfirmDelete] = createSignal(false)
        // Two title inputs exist (desktop pane + phone layer); bind separately and
        // focus the visible one — a shared ref would let the hidden lg:hidden layer
        // win the bind and focus() would silently no-op.
        let titleRef: HTMLInputElement | undefined
        let phoneTitleRef: HTMLInputElement | undefined
        let cancelRef: HTMLButtonElement | undefined

        function focusTitle() {
                const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
                ;(desktop ? titleRef : phoneTitleRef)?.focus()
        }

        const active = createMemo(() => app.notes.find((n) => n.id === activeId()) ?? null)

        // Sync draft when switching notes — tracks ONLY activeId (legacy deps
        // [activeId]); the note body is read untracked via the vanilla store so the
        // debounced save streaming back never clobbers in-flight typing.
        // PORT-NOTE: Solid 2's createEffect splits tracking (compute) from the side
        // effect — the compute reads exactly the fields the original tracked.
        createEffect(
                () => activeId(),
                (id) => {
                        if (!id) return
                        const n = appStore.getState().notes.find((x) => x.id === id)
                        if (n) setDraft({ title: n.title, subject: n.subject, content: n.content, tags: n.tags.join(', ') })
                },
        )

        // Debounced auto-save (legacy deps [draft]) — re-arms on every keystroke,
        // then updateNote persists 700ms after the last (zustand persist, local).
        // PORT-NOTE: the compute tracks exactly the four draft fields the original
        // effect depended on; activeId() inside the timeout read stays untracked.
        createEffect(
                () => [draft().title, draft().subject, draft().content, draft().tags] as const,
                ([title, subject, content, tags]) => {
                        const t = setTimeout(() => {
                                const id = activeId()
                                if (!id) return
                                const current = appStore.getState().notes.find((n) => n.id === id)
                                if (!current) return
                                appStore.getState().updateNote(id, {
                                        title: title || 'Untitled note',
                                        subject,
                                        content,
                                        tags: tags.split(',').map((x) => x.trim()).filter(Boolean),
                                })
                                setSavedFlash(true)
                                setTimeout(() => setSavedFlash(false), 1200)
                        }, 700)
                        return () => clearTimeout(t)
                },
        )

        const filtered = createMemo(() => {
                let list = app.notes
                if (subjectFilter() !== 'All') list = list.filter((n) => n.subject === subjectFilter())
                // Full-text search (Task 42): title, body and tags, case-insensitive.
                const q = query().trim().toLowerCase()
                if (q) {
                        list = list.filter(
                                (n) =>
                                        n.title.toLowerCase().includes(q) ||
                                        n.content.toLowerCase().includes(q) ||
                                        n.tags.some((t) => t.toLowerCase().includes(q)),
                        )
                }
                // Pinned notes float to the top (Task 44), recency within each group.
                return [...list].sort(
                        (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt - a.updatedAt,
                )
        })

        function createNote() {
                // Empty title on purpose: the list + editor header render the
                // 'Untitled note' fallback, and the placeholder-only input means the
                // first keystroke REPLACES the title instead of appending to it
                // (legacy pre-filled the input and typing concatenated).
                appStore.getState().addNote({ title: '', subject: subjectNames()[0] ?? 'General', content: '', tags: [] })
                // PORT-NOTE: svelte-sonner's toast.success maps to plain toast() —
                // the ported toast module has one call shape, toast(msg, { description }).
                toast('Note created')
                // newly added note is prepended; select it next tick, focus the title
                // PORT-NOTE: Svelte's `await tick()` inside the timeout is removed —
                // Solid effects settle synchronously after writes, so the editor layer
                // is mounted by the time focusTitle() runs.
                setTimeout(() => {
                        const newest = appStore.getState().notes[0]
                        if (newest) setActiveId(newest.id)
                        setEditorOpen(true) // phone: land straight in the editor
                        focusTitle()
                }, 0)
        }

        function openNote(id: string) {
                setActiveId(id)
                setEditorOpen(true) // phone: slide the editor over the list
        }

        function closeEditor() {
                setEditorOpen(false)
        }

        // Deleting the open note: confirm → delete → editor closes, focus lands on
        // the list. The store's deleteNote is destructive with no undo.
        function doDelete() {
                const note = active()
                if (!note) return
                appStore.getState().deleteNote(note.id)
                toast('Note deleted')
                setConfirmDelete(false)
                setEditorOpen(false)
                const rest = appStore.getState().notes
                setActiveId(rest[0]?.id ?? null)
        }

        // The confirm dialog moves focus to Cancel while open (Esc = cancel).
        // PORT-NOTE: Solid 2's createEffect splits tracking (compute) from the side
        // effect — same semantics as the original single-scope $effect.
        createEffect(
                () => confirmDelete(),
                (open) => {
                        if (!open) return
                        const onKey = (e: KeyboardEvent) => {
                                if (e.key === 'Escape') setConfirmDelete(false)
                        }
                        window.addEventListener('keydown', onKey)
                        // PORT-NOTE: Svelte's `tick().then(...)` becomes a microtask deferral —
                        // this effect runs before the <Show> below mounts the dialog, so the
                        // Cancel button is focused one microtask later, once it exists.
                        queueMicrotask(() => cancelRef?.focus())
                        return () => window.removeEventListener('keydown', onKey)
                },
        )

        function relTime(ts: number) {
                const d = Math.floor((Date.now() - ts) / 86400000)
                if (d === 0) return 'Today'
                if (d === 1) return 'Yesterday'
                return `${d}d ago`
        }

        return (
                <>
                        <h1 class="sr-only">Notes</h1>

                        <div class="relative h-full">
                                <div class="h-full flex gap-4">
                                        {/* List pane (full width below lg; left column on desktop) */}
                                        <GlassCard class="w-full lg:w-[320px] shrink-0 flex flex-col overflow-hidden">
                                                <div class="p-3 border-b border-border space-y-3">
                                                        <div class="flex items-center justify-between gap-2">
                                                                <span class="text-[12px] uppercase tracking-wider text-muted-foreground pl-1 tabular">{filtered().length} note{filtered().length === 1 ? '' : 's'}</span>
                                                                <button onClick={createNote} class="flex items-center gap-1.5 rounded-full bg-cream text-cream-foreground px-3 py-1.5 text-xs font-medium hover:opacity-90">
                                                                        <Plus class="size-3.5" /> New
                                                                </button>
                                                        </div>
                                                        <SearchInput value={query()} onInput={setQuery} placeholder="Search notes, tags…" />
                                                        <div class="flex items-center gap-1.5 flex-wrap">
                                                                <For each={subjectFilters()}>
                                                                        {(s) => <Pill active={subjectFilter() === s} onclick={() => setSubjectFilter(s)}>{s}</Pill>}
                                                                </For>
                                                        </div>
                                                </div>
                                                <div class="flex-1 overflow-y-auto scroll-area p-2 space-y-1">
                                                        <Show
                                                                when={filtered().length === 0}
                                                                fallback={
                                                                        <For each={filtered()}>
                                                                                {(n) => (
                                                                                        <button
                                                                                                onClick={() => openNote(n.id)}
                                                                                                class={cn(
                                                                                                        'group w-full rounded-xl p-3 text-left transition-all border relative',
                                                                                                        n.id === activeId() ? 'bg-white/10 border-border' : 'border-transparent hover:bg-white/5',
                                                                                                )}
                                                                                        >
                                                                                                <div class="flex items-center justify-between gap-2">
                                                                                                        <p class={cn('text-sm font-medium truncate', n.pinned && 'pr-4')}>{n.title}</p>
                                                                                                        <span class="text-[12px] text-muted-foreground shrink-0">{relTime(n.updatedAt)}</span>
                                                                                                </div>
                                                                                                <p class="text-xs text-muted-foreground line-clamp-2 mt-1">{n.content || 'No content yet'}</p>
                                                                                                <div class="flex items-center gap-1.5 mt-2">
                                                                                                        <span class="text-[12px] rounded-full bg-primary/15 text-primary px-2 py-0.5">{n.subject}</span>
                                                                                                        <Show when={n.pinned}>
                                                                                                                <span class="flex items-center gap-1 text-[12px] rounded-full bg-white/10 text-white/80 px-2 py-0.5">
                                                                                                                        <Pin class="size-2.5" /> Pinned
                                                                                                                </span>
                                                                                                        </Show>
                                                                                                        <For each={n.tags.slice(0, 2)}>
                                                                                                                {(t) => <span class="text-[12px] rounded-full bg-white/5 text-muted-foreground px-2 py-0.5">#{t}</span>}
                                                                                                        </For>
                                                                                                </div>
                                                                                                {/* Pin toggle: hover-reveal on desktop, always visible
                                                                                                                on touch (below lg) — a hover-only control is dead
                                                                                                                weight on a phone. */}
                                                                                                <span
                                                                                                        role="button"
                                                                                                        tabindex={0}
                                                                                                        aria-label={n.pinned ? 'Unpin note' : 'Pin note'}
                                                                                                        onClick={(e) => {
                                                                                                                e.stopPropagation()
                                                                                                                appStore.getState().setNotePinned(n.id, !n.pinned)
                                                                                                        }}
                                                                                                        onKeyDown={(e) => {
                                                                                                                if (e.key === 'Enter' || e.key === ' ') {
                                                                                                                        e.preventDefault()
                                                                                                                        e.stopPropagation()
                                                                                                                        appStore.getState().setNotePinned(n.id, !n.pinned)
                                                                                                                }
                                                                                                        }}
                                                                                                        class={cn(
                                                                                                                'absolute top-2 right-2 grid place-items-center size-5 rounded-md transition-all',
                                                                                                                'opacity-100 lg:opacity-0 lg:group-hover:opacity-100',
                                                                                                                n.pinned
                                                                                                                        ? 'bg-primary/20 text-primary'
                                                                                                                        : 'bg-white/5 text-muted-foreground hover:text-foreground',
                                                                                                        )}
                                                                                                >
                                                                                                        <Pin class={cn('size-3', n.pinned && 'fill-current')} />
                                                                                                </span>
                                                                                        </button>
                                                                                )}
                                                                        </For>
                                                                }
                                                        >
                                                                <EmptyState
                                                                        title={query().trim() ? 'No matches' : 'No notes found'}
                                                                        hint={query().trim() ? `Nothing in your notes matches “${query().trim()}”.` : 'Create one to get started.'}
                                                                        icon={<StickyNote class="size-6" />}
                                                                />
                                                        </Show>
                                                </div>
                                        </GlassCard>

                                        {/* Editor pane (desktop) */}
                                        <GlassCard class="hidden lg:flex flex-1 min-w-0 flex-col overflow-hidden">
                                                <Show
                                                        when={active()}
                                                        fallback={
                                                                <EmptyState title="No note selected" hint="Pick a note from the list or create a new one." icon={<FileText class="size-6" />} />
                                                        }
                                                >
                                                        {(note) => (
                                                                <>
                                                                        <div class="flex items-center justify-between gap-3 p-4 border-b border-border">
                                                                                <input
                                                                                        ref={(el) => (titleRef = el)}
                                                                                        value={draft().title}
                                                                                        onInput={(e) => setDraft((d) => ({ ...d, title: e.currentTarget.value }))}
                                                                                        placeholder="Note title"
                                                                                        aria-label="Note title"
                                                                                        class="flex-1 bg-transparent text-lg font-medium outline-none placeholder:text-muted-foreground"
                                                                                />
                                                                                <span class={cn('flex items-center gap-1.5 text-[12px] transition-opacity', savedFlash() ? 'text-white opacity-100' : 'text-muted-foreground opacity-70')}>
                                                                                        <Show when={savedFlash()} fallback={<Save class="size-3.5" />}>
                                                                                                <Check class="size-3.5" />
                                                                                        </Show>
                                                                                        {savedFlash() ? 'Saved' : 'Auto-save on'}
                                                                                </span>
                                                                                <IconButton
                                                                                        label={note().pinned ? 'Unpin note' : 'Pin note'}
                                                                                        active={!!note().pinned}
                                                                                        onclick={() => appStore.getState().setNotePinned(note().id, !note().pinned)}
                                                                                >
                                                                                        <Show when={note().pinned} fallback={<PinOff class="size-4" />}>
                                                                                                <Pin class="size-4 fill-current" />
                                                                                        </Show>
                                                                                </IconButton>
                                                                                <button
                                                                                        onClick={() => setConfirmDelete(true)}
                                                                                        class="grid place-items-center size-9 rounded-full bg-white/5 border border-border text-muted-foreground hover:text-white hover:bg-white/10"
                                                                                        aria-label="Delete note"
                                                                                >
                                                                                        <Trash2 class="size-4" />
                                                                                </button>
                                                                                <button
                                                                                        onClick={async () => {
                                                                                                try {
                                                                                                        await navigator.clipboard.writeText(`${draft().title}\n\n${draft().content}`)
                                                                                                        // PORT-NOTE: svelte-sonner's toast.success maps to plain toast() —
                                                                                                        // the ported toast module has one call shape, toast(msg, { description }).
                                                                                                        toast('Note copied to clipboard')
                                                                                                } catch {
                                                                                                        // PORT-NOTE: svelte-sonner's toast.error maps to plain toast() —
                                                                                                        // the ported toast module has one call shape, toast(msg, { description }).
                                                                                                        toast('Clipboard unavailable')
                                                                                                }
                                                                                        }}
                                                                                        class="grid place-items-center size-9 rounded-full bg-white/5 border border-border text-muted-foreground hover:text-white hover:bg-white/10"
                                                                                        aria-label="Copy note"
                                                                                >
                                                                                        <Copy class="size-4" />
                                                                                </button>
                                                                                <button
                                                                                        onClick={() => {
                                                                                                const blob = new Blob([`${draft().title}\n\n${draft().content}\n\nTags: ${draft().tags}\n`], { type: 'text/plain' })
                                                                                                const url = URL.createObjectURL(blob)
                                                                                                const a = document.createElement('a')
                                                                                                a.href = url
                                                                                                a.download = `${(draft().title || 'note').replace(/[^\w-]+/g, '-').toLowerCase()}.txt`
                                                                                                a.click()
                                                                                                URL.revokeObjectURL(url)
                                                                                                // PORT-NOTE: svelte-sonner's toast.success maps to plain toast() —
                                                                                                // the ported toast module has one call shape, toast(msg, { description }).
                                                                                                toast('Exported as .txt')
                                                                                        }}
                                                                                        class="grid place-items-center size-9 rounded-full bg-white/5 border border-border text-muted-foreground hover:text-white hover:bg-white/10"
                                                                                        aria-label="Export note as text file"
                                                                                >
                                                                                        <Download class="size-4" />
                                                                                </button>
                                                                        </div>

                                                                        <div class="flex items-center gap-3 px-4 py-3 border-b border-border flex-wrap">
                                                                                <div class="flex items-center gap-2">
                                                                                        <span class="text-xs text-muted-foreground">Subject</span>
                                                                                        <select
                                                                                                value={draft().subject}
                                                                                                onChange={(e) => setDraft((d) => ({ ...d, subject: e.currentTarget.value }))}
                                                                                                aria-label="Note subject"
                                                                                                class="rounded-lg bg-white/5 border border-border px-2.5 py-1.5 text-xs outline-none"
                                                                                        >
                                                                                                <For each={subjectNames().includes(draft().subject) ? subjectNames() : [draft().subject, ...subjectNames()]}>
                                                                                                        {(s) => <option value={s} class="bg-card">{s}</option>}
                                                                                                </For>
                                                                                        </select>
                                                                                </div>
                                                                                <div class="flex items-center gap-2 flex-1 min-w-[180px]">
                                                                                        <Tag class="size-3.5 text-muted-foreground" />
                                                                                        <input
                                                                                                value={draft().tags}
                                                                                                onInput={(e) => setDraft((d) => ({ ...d, tags: e.currentTarget.value }))}
                                                                                                placeholder="comma, separated, tags"
                                                                                                aria-label="Note tags"
                                                                                                class="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
                                                                                        />
                                                                                </div>
                                                                        </div>

                                                                        <textarea
                                                                                value={draft().content}
                                                                                onInput={(e) => setDraft((d) => ({ ...d, content: e.currentTarget.value }))}
                                                                                placeholder="Start writing your note... formulas, derivations, doubts, anything."
                                                                                aria-label="Note content"
                                                                                class="flex-1 resize-none bg-transparent p-5 text-sm leading-relaxed outline-none placeholder:text-muted-foreground scroll-area"
                                                                        ></textarea>
                                                                        <div class="px-5 py-2.5 border-t border-border text-[12px] text-muted-foreground flex items-center gap-4">
                                                                                <span>{draft().content.length} chars</span>
                                                                                <span>{draft().content.trim() ? draft().content.trim().split(/\s+/).length : 0} words</span>
                                                                        </div>
                                                                </>
                                                        )}
                                                </Show>
                                        </GlassCard>
                                </div>

                                {/* Editor layer (phone, <lg): full-screen over the list, with back */}
                                <Show when={editorOpen() && active()}>
                                        {(note) => (
                                                <GlassCard class="lg:hidden absolute inset-0 z-20 flex flex-col overflow-hidden rounded-2xl">
                                                        <div class="flex items-center gap-2 p-3 border-b border-border">
                                                                <button
                                                                        onClick={closeEditor}
                                                                        class="grid place-items-center size-9 rounded-full bg-white/5 border border-border text-muted-foreground hover:text-white hover:bg-white/10 shrink-0"
                                                                        aria-label="Back to notes list"
                                                                >
                                                                        <ChevronLeft class="size-4" />
                                                                </button>
                                                                <input
                                                                        ref={(el) => (phoneTitleRef = el)}
                                                                        value={draft().title}
                                                                        onInput={(e) => setDraft((d) => ({ ...d, title: e.currentTarget.value }))}
                                                                        placeholder="Note title"
                                                                        aria-label="Note title (mobile)"
                                                                        class="flex-1 min-w-0 bg-transparent text-[15px] font-medium outline-none placeholder:text-muted-foreground"
                                                                />
                                                                <span class={cn('grid place-items-center size-9 shrink-0 transition-opacity', savedFlash() ? 'text-white opacity-100' : 'text-muted-foreground opacity-0')}>
                                                                        <Check class="size-4" />
                                                                </span>
                                                                <button
                                                                        onClick={() => setConfirmDelete(true)}
                                                                        class="grid place-items-center size-9 rounded-full bg-white/5 border border-border text-muted-foreground hover:text-white hover:bg-white/10 shrink-0"
                                                                        aria-label="Delete note"
                                                                >
                                                                        <Trash2 class="size-4" />
                                                                </button>
                                                        </div>
                                                        <div class="flex items-center gap-3 px-4 py-2.5 border-b border-border">
                                                                <div class="flex items-center gap-2">
                                                                        <span class="text-xs text-muted-foreground">Subject</span>
                                                                        <select
                                                                                value={draft().subject}
                                                                                onChange={(e) => setDraft((d) => ({ ...d, subject: e.currentTarget.value }))}
                                                                                aria-label="Note subject"
                                                                                class="rounded-lg bg-white/5 border border-border px-2.5 py-1.5 text-xs outline-none"
                                                                        >
                                                                                <For each={subjectNames().includes(draft().subject) ? subjectNames() : [draft().subject, ...subjectNames()]}>
                                                                                        {(s) => <option value={s} class="bg-card">{s}</option>}
                                                                                </For>
                                                                        </select>
                                                                </div>
                                                                <div class="flex items-center gap-1.5 flex-1 min-w-0">
                                                                        <Tag class="size-3.5 text-muted-foreground shrink-0" />
                                                                        <input
                                                                                value={draft().tags}
                                                                                onInput={(e) => setDraft((d) => ({ ...d, tags: e.currentTarget.value }))}
                                                                                placeholder="comma, separated, tags"
                                                                                aria-label="Note tags"
                                                                                class="w-full min-w-0 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
                                                                        />
                                                                </div>
                                                        </div>
                                                        <textarea
                                                                value={draft().content}
                                                                onInput={(e) => setDraft((d) => ({ ...d, content: e.currentTarget.value }))}
                                                                placeholder="Start writing your note... formulas, derivations, doubts, anything."
                                                                aria-label="Note content"
                                                                class="flex-1 resize-none bg-transparent p-4 text-sm leading-relaxed outline-none placeholder:text-muted-foreground scroll-area"
                                                        ></textarea>
                                                        <div class="px-4 py-2.5 border-t border-border text-[12px] text-muted-foreground flex items-center gap-3">
                                                                <button
                                                                        onClick={() => appStore.getState().setNotePinned(note().id, !note().pinned)}
                                                                        class={cn('flex items-center gap-1.5 rounded-full px-2.5 py-1 border transition-colors', note().pinned ? 'bg-primary/20 text-primary border-primary/40' : 'bg-white/5 border-border text-muted-foreground hover:text-foreground')}
                                                                        aria-label={note().pinned ? 'Unpin note' : 'Pin note'}
                                                                >
                                                                        <Show when={note().pinned} fallback={<PinOff class="size-3" />}>
                                                                                <Pin class="size-3 fill-current" />
                                                                        </Show>
                                                                        {note().pinned ? 'Pinned' : 'Pin'}
                                                                </button>
                                                                <span class="ml-auto">{draft().content.length} chars</span>
                                                                <span>{draft().content.trim() ? draft().content.trim().split(/\s+/).length : 0} words</span>
                                                        </div>
                                                </GlassCard>
                                        )}
                                </Show>
                        </div>

                        {/* Delete confirmation — destructive with no undo, so it asks first.
                                        Centered card on desktop, near-full-width on phones. */}
                        <Show when={confirmDelete()}>
                                {/* svelte-ignore a11y_click_events_have_key_events */}
                                <div
                                        class="fixed inset-0 z-[100] grid place-items-center bg-black/60 backdrop-blur-sm p-4"
                                        onClick={() => setConfirmDelete(false)}
                                        role="dialog"
                                        aria-modal="true"
                                        aria-label="Delete note confirmation"
                                        tabindex="-1"
                                >
                                        <div
                                                class="w-[min(400px,92vw)] glass-strong rounded-2xl elev-3 p-5"
                                                onClick={(e) => e.stopPropagation()}
                                                role="presentation"
                                        >
                                                <div class="flex items-start gap-3">
                                                        <span class="grid place-items-center size-10 rounded-xl bg-white/5 border border-border text-muted-foreground shrink-0">
                                                                <Trash2 class="size-4" />
                                                        </span>
                                                        <div class="min-w-0">
                                                                <p class="text-sm font-medium">Delete “{active()?.title || 'Untitled note'}”?</p>
                                                                <p class="text-xs text-muted-foreground mt-1 leading-relaxed">This permanently removes the note on this device and in your cloud backups. There is no undo.</p>
                                                        </div>
                                                </div>
                                                <div class="flex justify-end gap-2 mt-5">
                                                        <button
                                                                ref={(el) => (cancelRef = el)}
                                                                onClick={() => setConfirmDelete(false)}
                                                                class="rounded-full px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground bg-white/5 border border-border transition-colors"
                                                        >
                                                                Cancel
                                                        </button>
                                                        <button
                                                                onClick={doDelete}
                                                                class="rounded-full px-4 py-2 text-xs font-medium bg-white text-black hover:opacity-90 transition-opacity"
                                                        >
                                                                Delete note
                                                        </button>
                                                </div>
                                        </div>
                                </div>
                        </Show>
                </>
        )
}
