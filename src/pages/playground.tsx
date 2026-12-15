// ============================================================================
// /playground — the dashboard layout editor (ui-reset rebuild).
// Legacy reference: src/lib/_legacy/pages/playground.svelte (79L, Task-38
// rewrite: a TOOLBAR over the shared bento mosaic — NOT a free-drag canvas;
// gridMode/updateWidget/bringToFront are dead API per the Task-49 audit).
// Spec: src/lib/pages/playground/CONTRACT.md + UI-BRIEF.md.
// ============================================================================
// KEPT FROM LEGACY (feature parity):
// - Sticky toolbar (top-0 z-30) that morphs with pageScrolled (>48px, glass) —
//   "Bento layout" chip, Reset, Widget (registry picker), View Dashboard.
// - The same BentoGrid /home renders, fed by the SAME app.widgets array —
//   edits are live on the dashboard; "preview" is navigation (setTab('home')).
// - Per-tile remove X injected via BentoGrid's overlay snippet: hover-reveal
//   on fine pointers, always visible + size-8 on coarse (touch).
// - Registry picker modal: GlassCard strong over black/50 backdrop, one entry
//   per WIDGET_REGISTRY type (duplicates allowed — ids are timestamped),
//   1-column below 380px so long titles never truncate.
// CONTRACT-mandated fixes over legacy:
// - Reset asks for confirmation (legacy fired resetWidgets instantly, no undo).
// - Designed empty canvas (legacy rendered a bare void).
// - Picker gains Escape-to-close + focus-in/focus-return (legacy had neither);
//   both dialogs get a focus trap.
// UPGRADES (beyond parity, all monochrome):
// 1. gridMode given a real job — an "Edit mode" toolbar toggle: dashed edit
//    frames + type labels on every tile, always-visible remove buttons, and a
//    faint dot-grid overlay behind the canvas. Off = clean preview (= /home).
// 2. Picker entries show their tile footprint (cols×rows derived from the
//    live BENTO_SPANS map, fallback 2×2) and an "N on canvas" count — honest
//    size info the legacy picker never showed.
// 3. Toolbar truth-chip: live tile count + "edits apply to Home instantly"
//    (the shared-array contract made explicit, instead of a fake unsaved badge).
// 4. Adding a widget toasts the tile title — the new tile dense-packs at the
//    mosaic tail, often below the fold, so the action needs visible feedback.
// ============================================================================
import { createMemo, createSignal, For, onSettled, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { toast } from '@/lib/toast'
import { LayoutGrid, RotateCcw, Plus, Eye, X, PencilRuler } from '@/components/icons'
import { app } from '@/state/store.solid'
import { WIDGET_REGISTRY } from '@/components/widgets/registry'
import BentoGrid, { BENTO_SPANS } from '@/components/bento'
import { GlassCard, EmptyState } from '@/components/ui'
import { pageScrolled } from '@/state/page-scrolled.solid'
import { cn } from '@/lib/utils'
import type { WidgetState } from '@/state/store'

export default function PlaygroundPage(): JSX.Element {
        const [picker, setPicker] = createSignal(false)
        const [confirmReset, setConfirmReset] = createSignal(false)

        let widgetBtnRef: HTMLButtonElement | undefined
        let resetBtnRef: HTMLButtonElement | undefined
        let pickerBackdropRef: HTMLDivElement | undefined
        let confirmBackdropRef: HTMLDivElement | undefined
        let cancelRef: HTMLButtonElement | undefined

        // How many copies of each type are on the canvas — the picker shows it.
        const typeCounts = createMemo(() => {
                const counts: Record<string, number> = {}
                for (const w of app.widgets) counts[w.type] = (counts[w.type] ?? 0) + 1
                return counts
        })

        // Tile footprint on the dashboard grid, derived from the LIVE span map
        // (bento.svelte). lg overrides sm when present; unknown types fall back to
        // the same 2×2 default the renderer uses.
        function spanLabel(type: string): string {
                const cls = BENTO_SPANS[type] ?? 'sm:col-span-2 sm:row-span-2'
                const col = /lg:col-span-(\d)/.exec(cls)?.[1] ?? /sm:col-span-(\d)/.exec(cls)?.[1] ?? '1'
                const row = /lg:row-span-(\d)/.exec(cls)?.[1] ?? /sm:row-span-(\d)/.exec(cls)?.[1] ?? '1'
                return `${col}×${row}`
        }

        // "N on canvas · click to add another" / "Click to add" — Record indexing is
        // `T | undefined` under noUncheckedIndexedAccess, so the check lives here.
        function countLabel(type: string): string {
                const n = typeCounts()[type]
                return n !== undefined && n > 0 ? `${n} on canvas · click to add another` : 'Click to add'
        }

        // --- picker (Escape + focus-in via the global key handler; focus-return here)
        function openPicker() {
                setPicker(true)
                // PORT-NOTE: was `tick().then(...)` — Solid's DOM writes settle
                // synchronously; the microtask keeps the same deferred-focus semantics.
                queueMicrotask(() => pickerBackdropRef?.querySelector<HTMLElement>('[role="dialog"]')?.focus())
        }
        function closePicker() {
                setPicker(false)
                widgetBtnRef?.focus()
        }
        function addFromPicker(type: string) {
                app.addWidget(type)
                toast(WIDGET_REGISTRY[type]?.title ?? type, { description: 'Added to the end of your dashboard.' })
                closePicker()
        }

        // --- reset confirm (CONTRACT: the legacy instant-reset foot-gun gets a guard)
        function openConfirm() {
                setConfirmReset(true)
                // PORT-NOTE: was `tick().then(...)` — see openPicker.
                queueMicrotask(() => cancelRef?.focus())
        }
        function closeConfirm() {
                setConfirmReset(false)
                resetBtnRef?.focus()
        }
        function doReset() {
                app.resetWidgets()
                setConfirmReset(false)
                toast('Layout reset', { description: 'The default dashboard layout is restored.' })
                resetBtnRef?.focus()
        }

        // Minimal focus trap (S8 minimum bar): Tab cycles inside the open dialog.
        function trapTab(e: KeyboardEvent, container: HTMLElement | undefined) {
                if (!container) return
                const focusables = Array.from(
                        container.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
                ).filter((el) => !el.hasAttribute('disabled'))
                if (focusables.length === 0) return
                // PORT-NOTE: `!` — the length guard above guarantees both indices exist
                // (noUncheckedIndexedAccess can't see it).
                const first = focusables[0]!
                const last = focusables[focusables.length - 1]!
                if (e.shiftKey && (document.activeElement === first || document.activeElement === container)) {
                        e.preventDefault()
                        last.focus()
                } else if (!e.shiftKey && document.activeElement === last) {
                        e.preventDefault()
                        first.focus()
                }
        }

        function onKeydown(e: KeyboardEvent) {
                if (picker()) {
                        if (e.key === 'Escape') {
                                e.preventDefault()
                                closePicker()
                        } else if (e.key === 'Tab') {
                                trapTab(e, pickerBackdropRef)
                        }
                        return
                }
                if (confirmReset()) {
                        if (e.key === 'Escape') {
                                e.preventDefault()
                                closeConfirm()
                        } else if (e.key === 'Tab') {
                                trapTab(e, confirmBackdropRef)
                        }
                }
        }

        // <svelte:window onkeydown> equivalent — one global listener for the page.
        onSettled(() => {
                window.addEventListener('keydown', onKeydown)
                return () => window.removeEventListener('keydown', onKeydown)
        })

        const toolbarPill =
                'flex items-center gap-1.5 rounded-full bg-white/5 border border-border px-3 py-1.5 text-xs hover:bg-white/10 transition-colors'

        return (
                <>
                        <h1 class="sr-only">Playground — dashboard layout editor</h1>

                        <div class="relative w-full">
                                {/* Toolbar — morphs in sync with the nav chrome: ambient and borderless at
                                                                rest, condensing to glass once the canvas scrolls (shared scroll hub). */}
                                <div
                                        class={cn(
                                                'sticky top-0 z-30 flex flex-wrap items-center gap-x-2.5 gap-y-2 px-5 py-3 transition-colors duration-300',
                                                pageScrolled.value
                                                        ? 'bg-background/70 backdrop-blur-xl border-b border-border/60'
                                                        : 'bg-transparent border-b border-transparent'
                                        )}
                                >
                                        <span class="flex items-center gap-1.5 rounded-full border border-border bg-white/5 px-3 py-1.5 text-xs text-muted-foreground">
                                                <LayoutGrid class="size-3.5" aria-hidden="true" /> Bento layout
                                        </span>
                                        <button ref={(e) => (resetBtnRef = e)} onClick={openConfirm} class={toolbarPill}>
                                                <RotateCcw class="size-3.5" aria-hidden="true" /> Reset
                                        </button>
                                        <button ref={(e) => (widgetBtnRef = e)} onClick={openPicker} class={toolbarPill}>
                                                <Plus class="size-3.5" aria-hidden="true" /> Widget
                                        </button>
                                        <button
                                                onClick={() => { app.setGridMode(!app.gridMode) }}
                                                aria-pressed={app.gridMode ? 'true' : 'false'}
                                                class={cn(
                                                        toolbarPill,
                                                        app.gridMode && 'bg-white/15 text-primary border-white/25 hover:bg-white/15'
                                                )}
                                        >
                                                <PencilRuler class="size-3.5" aria-hidden="true" /> Edit mode
                                        </button>
                                        <button onClick={() => app.setTab('home')} class="flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs font-medium">
                                                <Eye class="size-3.5" aria-hidden="true" /> View Dashboard
                                        </button>
                                        {/* The shared-array contract, made visible: these tiles ARE the dashboard. */}
                                        <p class="ml-auto hidden md:flex items-center gap-2 text-[12px] text-muted-foreground">
                                                <span class="size-1.5 rounded-full bg-primary/70" aria-hidden="true"></span>
                                                {app.widgets.length} {app.widgets.length === 1 ? 'tile' : 'tiles'} · edits apply to Home instantly
                                        </p>
                                </div>

                                <div class="p-4 pt-2 sm:p-5 sm:pt-3">
                                        <Show
                                                when={app.widgets.length === 0}
                                                fallback={
                                                        <div class="relative w-full">
                                                                <Show when={app.gridMode}>
                                                                        {/* Edit-mode graph paper: faint dot grid behind the mosaic (paints
                                                                                                        behind the tiles — DOM order among positioned children). */}
                                                                        <div
                                                                                aria-hidden="true"
                                                                                class="pointer-events-none absolute -inset-4 rounded-2xl"
                                                                                style="background-image: radial-gradient(rgba(255, 255, 255, 0.13) 1px, transparent 1.4px); background-size: 22px 22px;"
                                                                        ></div>
                                                                </Show>
                                                                <BentoGrid
                                                                        widgets={app.widgets}
                                                                        // PORT-NOTE: BentoGrid's `overlay` snippet becomes a render prop
                                                                        // (same per-tile chrome, receives the WidgetState).
                                                                        overlay={(w: WidgetState) => (
                                                                                <>
                                                                                        <Show when={app.gridMode}>
                                                                                                {/* Edit-mode tile chrome: dashed frame + the raw type key
                                                                                                                                (unregistered/stale types become visible, never cryptic). */}
                                                                                                <div aria-hidden="true" class="pointer-events-none absolute inset-1.5 rounded-xl border border-dashed border-white/20"></div>
                                                                                                <span class="pointer-events-none absolute bottom-2 left-2.5 z-[5] rounded-md bg-black/50 px-1.5 py-0.5 text-[12px] text-muted-foreground backdrop-blur-sm">
                                                                                                        {w.type}
                                                                                                </span>
                                                                                        </Show>
                                                                                        <button
                                                                                                data-remove
                                                                                                onClick={() => app.removeWidget(w.id)}
                                                                                                aria-label={`Remove ${WIDGET_REGISTRY[w.type]?.title ?? w.type}`}
                                                                                                class={cn(
                                                                                                        'absolute top-1.5 right-1.5 z-10 grid place-items-center size-6 rounded-md text-muted-foreground hover:bg-destructive/20 hover:text-destructive transition-opacity',
                                                                                                        app.gridMode
                                                                                                                ? 'opacity-100'
                                                                                                                : 'opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 pointer-coarse:size-8'
                                                                                                )}
                                                                                        >
                                                                                                <X class="size-3.5" aria-hidden="true" />
                                                                                        </button>
                                                                                </>
                                                                        )}
                                                                />
                                                        </div>
                                                }
                                        >
                                                {/* Empty canvas (legacy rendered a void): a real state with both escapes. */}
                                                <GlassCard class="grid w-full min-h-[420px] place-items-center p-6">
                                                        <EmptyState
                                                                title="Your dashboard is empty"
                                                                hint="Compose the mosaic Home renders — every change here is live and saved automatically."
                                                                icon={<LayoutGrid class="size-6" aria-hidden="true" />}
                                                                cta={
                                                                        <div class="flex items-center justify-center gap-2 mt-2 flex-wrap">
                                                                                <button onClick={openPicker} class="flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-medium">
                                                                                        <Plus class="size-3.5" aria-hidden="true" /> Add your first widget
                                                                                </button>
                                                                                <button onClick={openConfirm} class={toolbarPill + ' px-4 py-2'}>
                                                                                        <RotateCcw class="size-3.5" aria-hidden="true" /> Restore defaults
                                                                                </button>
                                                                        </div>
                                                                }
                                                        />
                                                </GlassCard>
                                        </Show>
                                </div>
                        </div>

                        {/* Registry picker — one entry per WIDGET_REGISTRY type; duplicates are legal
                                                        (each copy gets a timestamped id), so entries never disable. */}
                        <Show when={picker()}>
                                <div
                                        ref={(e) => (pickerBackdropRef = e)}
                                        class="fixed inset-0 z-[80] grid place-items-center bg-black/50 backdrop-blur-sm p-4"
                                        onClick={(e) => {
                                                if (e.target === e.currentTarget) closePicker()
                                        }}
                                        role="presentation"
                                >
                                        <GlassCard strong role="dialog" aria-modal="true" aria-label="Add a widget" tabindex={-1} class="w-[min(560px,92vw)] p-5">
                                                <div class="flex items-center justify-between mb-4">
                                                        <p class="text-sm font-medium">Add a widget</p>
                                                        <button onClick={closePicker} class="text-muted-foreground hover:text-foreground" aria-label="Close"><X class="size-4" aria-hidden="true" /></button>
                                                </div>
                                                {/* 1-col below 380px so long widget titles never truncate on small phones */}
                                                <div class="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2 max-h-[50vh] overflow-y-auto scroll-thin">
                                                        <For each={Object.entries(WIDGET_REGISTRY)}>
                                                                {([type, def]) => (
                                                                        <button
                                                                                onClick={() => addFromPicker(type)}
                                                                                class="rounded-xl border border-border bg-white/5 p-3 text-left hover:bg-white/10 hover:border-primary/40 transition-colors"
                                                                        >
                                                                                <div class="flex items-center justify-between gap-2">
                                                                                        <p class="text-[13px] font-medium truncate">{def.title}</p>
                                                                                        <span class="shrink-0 rounded-md border border-border bg-white/5 px-1.5 py-0.5 text-[12px] tabular text-muted-foreground" title="Tile size on the dashboard grid">
                                                                                                {spanLabel(type)}
                                                                                        </span>
                                                                                </div>
                                                                                <p class="text-[12px] text-muted-foreground mt-0.5">
                                                                                        {countLabel(type)}
                                                                                </p>
                                                                        </button>
                                                                )}
                                                        </For>
                                                </div>
                                        </GlassCard>
                                </div>
                        </Show>

                        {/* Reset confirm — resetWidgets is destructive with no undo; legacy fired it
                                                        instantly, the contract demands a guard. Esc / backdrop click = Cancel. */}
                        <Show when={confirmReset()}>
                                <div
                                        ref={(e) => (confirmBackdropRef = e)}
                                        class="fixed inset-0 z-[100] grid place-items-center bg-black/60 backdrop-blur-sm p-4"
                                        onClick={(e) => {
                                                if (e.target === e.currentTarget) closeConfirm()
                                        }}
                                        role="presentation"
                                >
                                        <div role="dialog" aria-modal="true" aria-label="Reset layout confirmation" tabindex={-1} class="w-[min(400px,92vw)] glass-strong rounded-2xl elev-3 p-5">
                                                <div class="flex items-start gap-3">
                                                        <span class="grid place-items-center size-10 rounded-xl bg-white/5 border border-border text-muted-foreground shrink-0">
                                                                <RotateCcw class="size-4" aria-hidden="true" />
                                                        </span>
                                                        <div class="min-w-0">
                                                                <p class="text-sm font-medium">Reset layout to defaults?</p>
                                                                <p class="text-xs text-muted-foreground mt-1 leading-relaxed">
                                                                        This replaces your current dashboard with the standard tile layout. Your own arrangement is not recoverable — export a backup in Settings first if you want to keep it.
                                                                </p>
                                                        </div>
                                                </div>
                                                <div class="flex justify-end gap-2 mt-5">
                                                        <button
                                                                ref={(e) => (cancelRef = e)}
                                                                onClick={closeConfirm}
                                                                class="rounded-full px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground bg-white/5 border border-border transition-colors"
                                                        >
                                                                Cancel
                                                        </button>
                                                        <button
                                                                onClick={doReset}
                                                                class="rounded-full px-4 py-2 text-xs font-medium bg-destructive text-destructive-foreground hover:opacity-90 transition-opacity"
                                                        >
                                                                Reset layout
                                                        </button>
                                                </div>
                                        </div>
                                </div>
                        </Show>
                </>
        )
}
