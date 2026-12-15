// ============================================================================
// SettingsPanel — the RIGHT pane of the merged /profile page (profile left /
// settings right), ported faithfully from src/lib/_legacy/settings.svelte.
// Spec: src/lib/pages/profile/CONTRACT.md + UI-BRIEF.md (B0–B9).
// ============================================================================
// KEPT FROM LEGACY: sticky "Saved" flash, Study Goals (slider + countdown
// with REAL validation — the brief's OPEN QUESTION resolved in favour of the
// widget's guards), per-kind notification prefs (fail-open, grouping
// override), density + reduce-motion, app/install card, dashboard shortcuts,
// export/import backup (confirm + summary counts before any overwrite), the
// multi-slot local snapshot save (auto slot is layout-owned —
// this page only forces ONE write when the toggle turns on) and the danger
// zone. NEW per CONTRACT: confirm dialogs for restore/import/reset/clear.
// ============================================================================
// PORT-NOTE (Svelte → Solid): {#snippet} → local components; $state/$derived/
// $effect → createSignal/createMemo/createEffect (+returned teardown); svelte-sonner
// → @/lib/toast (single style — see inline note); `tick()` → `queueMicrotask`.
import { For, Match, Show, Switch, createEffect, createSignal, onSettled } from 'solid-js'
import type { JSX } from '@solidjs/web'
import {
        Bell, Target, Layout, RotateCcw, Sliders, Check, Trash2, Sparkles,
        Download, Upload, Award, ClipboardCheck, Timer, Play, Radio,
        MessagesSquare, Sun, Database, CloudUpload, CloudDownload, RefreshCw, Cloud, CloudOff,
        Layers, Smartphone, Wifi, Plus, X, PencilRuler, LayoutGrid
} from '@/components/icons'
import { GlassCard, Toggle, Segmented } from '@/components/ui'
import { app } from '@/state/store.solid'
import { appStore, type NotificationKind } from '@/state/store'
import { ACCENTS } from '@/lib/theme/accents'
import { MIN_UI_SCALE, MAX_UI_SCALE } from '@/lib/theme/scale'
import { cloudSnapshotPayload, runAutoCloudSave } from '@/data/backup/cloud-snapshot'
import { listSlots, saveSlot, readSlot, deleteSlot } from '@/data/backup/local-cloud'
import { useInstall } from '@/state/install.solid'
import { WIDGET_REGISTRY } from '@/components/widgets/registry'
import { cn } from '@/lib/utils'
// PORT-NOTE: svelte-sonner → the ported @/lib/toast (single style, no
// success/error/info variants) — every variant call maps 1:1 to toast(msg, opts).
import { toast } from '@/lib/toast'
import Row from './SettingsRow'
import PackagesPanel from './PackagesPanel'

export default function SettingsPanel(): JSX.Element {
        // Mirrors KIND_META in the notification center — same icon language so users
        // recognise the kinds they're muting from the inbox rows themselves.
        const KIND_META: Record<NotificationKind, { icon: typeof Bell; label: string; desc: string }> = {
                achievement: { icon: Award, label: 'Achievement unlocks', desc: 'Badges you earn from real activity' },
                milestone: { icon: Target, label: 'Personal milestones', desc: 'New bests and points rungs — you vs. you' },
                test: { icon: ClipboardCheck, label: 'Test results', desc: 'Scores, points and deadline alerts' },
                focus: { icon: Timer, label: 'Focus sessions', desc: 'Pomodoro completions and breaks' },
                lecture: { icon: Play, label: 'Lectures', desc: 'Video completion updates' },
                live: { icon: Radio, label: 'Live classes', desc: 'Class reminders and stream alerts' },
                doubt: { icon: MessagesSquare, label: 'Doubt activity', desc: 'Votes and answers on your doubts' },
                day: { icon: Sun, label: 'Daily reports', desc: 'Day rollover and streak updates' },
                system: { icon: Sparkles, label: 'System', desc: 'Test messages and maintenance notes' }
        }

        const ACTIVITY_KINDS: NotificationKind[] = ['achievement', 'milestone', 'test', 'focus', 'lecture']
        const REMINDER_KINDS: NotificationKind[] = ['live', 'doubt', 'day', 'system']

        // Typed so Segmented's generic resolves to the exact union setDensity expects.
        const DENSITY_OPTIONS: { value: 'comfortable' | 'compact'; label: string }[] = [
                { value: 'comfortable', label: 'Comfortable' },
                { value: 'compact', label: 'Compact' }
        ]


        type CloudSlot = { slot: string; bytes: number; updatedAt: string }
        const MAX_SLOTS = 6

        // Restore-overwrite shape guard: a payload must contain at least one of these
        // known data keys BEFORE it may reach applyBackup's whitelist.
        const KNOWN_KEYS = ['points', 'notes', 'history', 'profile', 'videoProgress', 'doubts', 'notifications', 'streak']

        // Native-style install story (Task 25). ssr=false → module state is client-only.
        const inst = useInstall()
        const installed = () => inst.installed

        const [savedFlash, setSavedFlash] = createSignal(false)
        let fileRef: HTMLInputElement | undefined

        function flash() {
                setSavedFlash(true)
                setTimeout(() => setSavedFlash(false), 1200)
        }

        const [pickerOpen, setPickerOpen] = createSignal(false)

        // --- Confirm dialog (CONTRACT requirement) ---------------------------------
        // Legacy applied restores / resets / clears instantly with only a toast;
        // the contract demands a confirm + summary counts before any overwrite.
        type ConfirmSpec = {
                icon: typeof Bell
                title: string
                body: string
                confirmLabel: string
                action: () => void
        }
        const [confirmSpec, setConfirmSpec] = createSignal<ConfirmSpec | null>(null)
        let confirmCancelRef: HTMLButtonElement | undefined

        createEffect(
                () => confirmSpec(),
                (spec) => {
                        if (!spec) return
                        const onKey = (e: KeyboardEvent) => {
                                if (e.key === 'Escape') setConfirmSpec(null)
                        }
                        window.addEventListener('keydown', onKey)
                        // PORT-NOTE: was `tick().then(...)` — Solid's DOM writes settle
                        // synchronously; the microtask keeps the same deferred-focus semantics.
                        queueMicrotask(() => confirmCancelRef?.focus())
                        return () => window.removeEventListener('keydown', onKey)
                },
        )

        // "N notes · N attempts · X pts" — parsed from the snapshot BEFORE applying,
        // so the dialog can show what will be overwritten.
        function backupSummary(s: Record<string, unknown>): string {
                const notes = Array.isArray(s.notes) ? (s.notes as unknown[]).length : 0
                const history = Array.isArray(s.history) ? (s.history as unknown[]).length : 0
                const pts = typeof s.points === 'number' ? s.points : 0
                return `${notes} notes · ${history} attempts · ${pts.toLocaleString()} pts`
        }

        // --- Snapshot slots (frontend-only; localStorage via local-cloud.ts) --------
        // Every slot holds a complete app snapshot; the slot index (names, sizes,
        // timestamps) reads straight from localStorage — synchronous, no server.
        const [cloudSlots, setCloudSlots] = createSignal<CloudSlot[] | null>(null) // null = loading
        const [cloudState, setCloudState] = createSignal<'idle' | 'busy'>('idle')
        const [newSlotName, setNewSlotName] = createSignal('')

        function refreshCloudSlots() {
                setCloudSlots(listSlots())
        }

        onSettled(() => {
                void refreshCloudSlots()
        })
        // NOTE: cloudSnapshotPayload() lives in lib/cloud-snapshot.ts so the layout's
        // auto-save (and anything else) shares the exact same serializer.

        function saveSnapshotToCloud(slot: string) {
                setCloudState('busy')
                const payload = cloudSnapshotPayload()
                const ok = saveSlot(slot, payload)
                setCloudState('idle')
                if (!ok) {
                        toast('Snapshot save failed', { description: 'Browser storage refused the write (full or blocked).' })
                        return
                }
                toast(`Snapshot saved to “${slot}”`, {
                        description: `${Math.round(payload.length / 1024)} KB stored — restore it anytime from this browser.`
                })
                refreshCloudSlots()
                flash()
        }

        function loadSnapshotFromCloud(slot: string) {
                const d = readSlot(slot)
                if (!d.exists || !d.payload) {
                        toast('Restore failed', { description: `The snapshot “${slot}” is missing or unreadable.` })
                        return
                }
                try {
                        const parsed: unknown = JSON.parse(d.payload)
                        const state = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
                        if (!state || !KNOWN_KEYS.some((k) => k in state)) throw new Error('shape')
                        // CONTRACT: confirm before an overwrite — summary counts are read from
                        // the fetched payload BEFORE applyBackup touches anything.
                        setConfirmSpec({
                                icon: CloudDownload,
                                title: `Load snapshot “${slot}”?`,
                                body: `Restoring overwrites the matching local data with this snapshot: ${backupSummary(state)}. Your streak is always re-derived from the local heatmap and is never replaced.`,
                                confirmLabel: 'Restore snapshot',
                                action: () => {
                                        appStore.getState().applyBackup(state)
                                        toast(`Snapshot “${slot}” restored`, {
                                                description: `${Object.keys(state).length} fields merged from the snapshot.`
                                        })
                                        flash()
                                }
                        })
                } catch {
                        toast('Restore failed', { description: `The snapshot “${slot}” is missing or unreadable.` })
                }
        }

        function deleteCloudSave(slot: string) {
                deleteSlot(slot)
                toast(`Snapshot “${slot}” deleted`, { description: 'The snapshot was removed. Local data untouched.' })
                refreshCloudSlots()
                flash()
        }

        function saveAsNewSlot() {
                const name = newSlotName().trim().replace(/\s+/g, '-').slice(0, 40)
                if (!name) {
                        toast('Name your slot', { description: 'Give the snapshot a short name, e.g. “pre-mocks”.' })
                        return
                }
                // The reserved “auto” slot is the machine-written daily backup and does not
                // consume one of the user-facing named slots.
                const namedCount = (cloudSlots() ?? []).filter((s) => s.slot !== 'auto').length
                if (cloudSlots() && namedCount >= MAX_SLOTS && !cloudSlots()!.some((s) => s.slot === name)) {
                        toast(`Slot limit reached (${MAX_SLOTS})`, { description: 'Delete an old snapshot to free a slot.' })
                        return
                }
                const overwriting = cloudSlots()?.some((s) => s.slot === name) ?? false
                setNewSlotName('')
                if (overwriting) {
                        toast(`Overwriting existing slot “${name}”`, { description: 'The old snapshot in this slot will be replaced.' })
                }
                saveSnapshotToCloud(name)
        }

        // --- Data backup -----------------------------------------------------------
        // The export wrapper carries the REAL app version (CONTRACT: "payload carries
        // appVersion"; the brief flags the legacy hardcoded '2.2' as stale).
        let cachedAppVersion: string | null = null
        async function currentAppVersion(): Promise<string> {
                if (cachedAppVersion) return cachedAppVersion
                try {
                        const r = await fetch('/version.txt')
                        if (r.ok) {
                                const v = (await r.text()).trim()
                                if (v) return (cachedAppVersion = v)
                        }
                } catch {
                        /* offline — fall back below */
                }
                return (cachedAppVersion = 'unknown')
        }

        async function exportBackup() {
                // data-only snapshot — same serializer the cloud save uses.
                const data: Record<string, unknown> = JSON.parse(cloudSnapshotPayload())
                const payload = {
                        app: 'project-delta',
                        version: 2,
                        appVersion: await currentAppVersion(),
                        exportedAt: new Date().toISOString(),
                        state: data
                }
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = `project-delta-backup-${new Date().toISOString().slice(0, 10)}.json`
                a.click()
                URL.revokeObjectURL(url)
                // Count-aware confirmation so users KNOW what they just saved (Task 44).
                const notes = Array.isArray(data.notes) ? (data.notes as unknown[]).length : 0
                const history = Array.isArray(data.history) ? (data.history as unknown[]).length : 0
                const pts = typeof data.points === 'number' ? data.points : 0
                toast('Backup exported', {
                        description: `${notes} notes · ${history} attempts · ${pts.toLocaleString()} pts — keep the JSON safe.`
                })
                flash()
        }

        function onImportFile(e: Event & { currentTarget: HTMLInputElement }) {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = '' // allow re-importing the same file in this session
                if (!file) return
                const reader = new FileReader()
                reader.onload = () => {
                        try {
                                const parsed: unknown = JSON.parse(String(reader.result))
                                const state =
                                        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
                                                ? ((parsed as Record<string, unknown>).state ?? parsed)
                                                : null
                                if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('bad shape')
                                const s = state as Record<string, unknown>
                                if (!KNOWN_KEYS.some((k) => k in s)) throw new Error('not a Project Delta backup')
                                setConfirmSpec({
                                        icon: Upload,
                                        title: 'Import backup?',
                                        body: `Restoring overwrites the matching local data with this file: ${backupSummary(s)}. Your streak is always re-derived from the local heatmap and is never replaced.`,
                                        confirmLabel: 'Restore backup',
                                        action: () => {
                                                const imported = Object.keys(s).filter((k) => typeof s[k] !== 'function' && s[k] !== undefined).length
                                                appStore.getState().applyBackup(s)
                                                const n = Array.isArray(s.notes) ? (s.notes as unknown[]).length : 0
                                                const h = Array.isArray(s.history) ? (s.history as unknown[]).length : 0
                                                toast('Backup restored', {
                                                        description: `${imported} fields merged — ${n} notes · ${h} attempts back in place.`
                                                })
                                                flash()
                                        }
                                })
                        } catch {
                                toast('Import failed', {
                                        description: 'That file is not a valid Project Delta backup.'
                                })
                        }
                }
                reader.readAsText(file)
        }

        function askClearData() {
                setConfirmSpec({
                        icon: Trash2,
                        title: 'Clear all local data?',
                        body: 'Wipes every note, score, point, preference and widget arrangement on this device, then reloads the app. Cloud snapshots on the server are not touched. There is no undo.',
                        confirmLabel: 'Clear data',
                        action: () => {
                                // persist.clearStorage() wipes the actual persist key (project-delta-v2).
                                try {
                                        appStore.persist.clearStorage()
                                } catch {
                                        /* storage unavailable — reload still resets the session */
                                }
                                localStorage.removeItem('project-delta-v1') // legacy key from early builds
                                location.reload()
                        }
                })
        }

        function askResetWidgets() {
                setConfirmSpec({
                        icon: RotateCcw,
                        title: 'Reset dashboard layout?',
                        body: 'Restores the default home dashboard arrangement — custom sizes, positions and hidden widgets on this device are replaced. Your notes, scores and points are untouched.',
                        confirmLabel: 'Reset layout',
                        action: () => {
                                appStore.getState().resetWidgets()
                                toast('Dashboard layout reset')
                                flash()
                        }
                })
        }

        function sendTestNotification() {
                appStore.getState().pushNotification({
                        kind: 'system',
                        title: 'Test notification',
                        body: 'If this is in your inbox, the System kind is allowed.',
                        tab: 'home'
                })
                if (!appStore.getState().notifPrefs.system) {
                        toast('System notifications are muted', {
                                description: 'The test message was suppressed — allow the System kind to receive it.'
                        })
                } else {
                        toast('Test notification sent', { description: 'Open the bell to read it.' })
                }
        }

        // --- Countdown validation (widget guards adopted per the brief's OQ) -------
        // The legacy settings row committed ANY date — including past ones — and the
        // dashboard widget clamped to "0 days". The rebuilt panel validates like
        // WidgetCustomCountdown: empty → hint, past (end-of-day before now) → alert,
        // and nothing is committed in either case.
        const [countdownError, setCountdownError] = createSignal<'' | 'empty' | 'past'>('')
        function onCountdownDate(e: Event & { currentTarget: HTMLInputElement }) {
                const v = e.currentTarget.value
                if (!v) {
                        setCountdownError('empty')
                        return
                }
                if (new Date(`${v}T23:59:59.999`).getTime() < Date.now()) {
                        setCountdownError('past')
                        return
                }
                setCountdownError('')
                appStore.getState().setCountdown(app.countdownLabel, v)
                flash()
        }

        // "just now" / "5m ago" / "2h ago" / "3d ago" — for the cloud-save chips
        function formatRelTime(iso: string): string {
                const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
                if (s < 60) return 'just now'
                const m = Math.floor(s / 60)
                if (m < 60) return `${m}m ago`
                const h = Math.floor(m / 60)
                if (h < 24) return `${h}h ago`
                return `${Math.floor(h / 24)}d ago`
        }

        const mutedCount = () => Object.values(app.notifPrefs).filter((v) => !v).length
        const allMuted = () => mutedCount() === Object.keys(app.notifPrefs).length

        // PORT-NOTE: the `sectionTitle` {#snippet} maps to a local component (Solid
        // has no snippets); call sites and classes are unchanged.
        function SectionTitle(props: { Ic: typeof Bell; title: string; iconClass?: string }): JSX.Element {
                return (
                        <p class="flex items-center gap-2 text-sm font-medium mb-4 pb-3 border-b border-border">
                                <span class="text-primary"><props.Ic class={props.iconClass ?? 'size-4'} /></span> {props.title}
                        </p>
                )
        }

        // PORT-NOTE: the `kindRow` {#snippet} maps to a local component closing over
        // `flash()` (same lexical scope the snippet had).
        function KindRow(props: { kind: NotificationKind }): JSX.Element {
                const meta = () => KIND_META[props.kind]
                const enabled = () => app.notifPrefs[props.kind] !== false
                const noCollapse = () => app.notifNoCollapse[props.kind] === true
                return (
                        <div class="flex items-center gap-3 py-2.5">
                                <span
                                        class={cn(
                                                'grid place-items-center size-8 rounded-lg border shrink-0 transition-colors',
                                                enabled() ? 'bg-white/10 border-white/20' : 'bg-white/[0.03] border-border opacity-50'
                                        )}
                                >
                                        <Show when={meta().icon} keyed>
                                                {(Ic) => <Ic class="size-4" />}
                                        </Show>
                                </span>
                                <div class="flex-1 min-w-0">
                                        <p class="text-sm truncate">
                                                {meta().label}
                                                <Show when={noCollapse()}>
                                                        <span class="ml-2 rounded-full bg-white/10 border border-white/15 px-1.5 py-px text-[12px] uppercase tracking-wide text-white/70 align-middle">
                                                                expanded
                                                        </span>
                                                </Show>
                                        </p>
                                        <p class="text-[12px] text-muted-foreground">{meta().desc}</p>
                                </div>
                                {/* Grouping override — irrelevant while the kind is muted, so it dims */}
                                {/* PORT-NOTE: boolean aria-pressed uses the string form (same reason as
                                the Toggle aria-checked PORT-NOTE — Solid 2 renders a bare boolean
                                aria-* as an empty attribute). */}
                                <button
                                        onClick={() => {
                                                appStore.getState().setNotifNoCollapse(props.kind, !noCollapse())
                                                toast(noCollapse() ? 'Grouping back on' : 'Always expanded', {
                                                        description: noCollapse()
                                                                ? `Consecutive ${meta().label.toLowerCase()} items will group again.`
                                                                : `${meta().label} items always show one by one — no “+N more” rows.`
                                                })
                                                flash()
                                        }}
                                        disabled={!enabled()}
                                        aria-pressed={noCollapse() ? 'true' : 'false'}
                                        aria-label={`Never group ${meta().label.toLowerCase()} notifications`}
                                        title={noCollapse() ? 'Grouping off — always expanded' : 'Groups consecutive items (spam guard)'}
                                        class={cn(
                                                'grid place-items-center size-7 rounded-full border shrink-0 transition-colors',
                                                noCollapse()
                                                        ? 'bg-white/15 border-white/30 text-white'
                                                        : 'bg-white/[0.03] border-border text-muted-foreground hover:text-foreground hover:bg-white/10',
                                                !enabled() && 'opacity-30 pointer-events-none'
                                        )}
                                >
                                        <Layers class="size-3.5" />
                                </button>
                                <Toggle
                                        checked={enabled()}
                                        onchange={(v) => {
                                                appStore.getState().setNotifPref(props.kind, v)
                                                flash()
                                        }}
                                        label={`${meta().label} notifications`}
                                />
                        </div>
                )
        }

        return (
                <>
                        {/* No pane header (Task 23) — only the Saved flash survives, floating
                        right at the top of the settings column. */}
                        <div class="sticky top-0 z-10 pt-1 pb-1 flex justify-end pointer-events-none">
                                <Show when={savedFlash()}>
                                        <span class="flex items-center gap-1.5 text-xs text-white"><Check class="size-4" /> Saved</span>
                                </Show>
                        </div>

                        {/* Goals */}
                        <GlassCard data-guide="study-goals" class="p-5">
                                <SectionTitle Ic={Target} title="Study Goals" />
                                <div class="space-y-4">
                                        <Row label="Daily study goal" hint="Target hours per day (powers your goal ring and daily streak)">
                                                <div class="flex items-center gap-2">
                                                        <input
                                                                id="daily-goal-hours"
                                                                type="number"
                                                                min={0.5}
                                                                max={24}
                                                                step={0.5}
                                                                value={app.dailyGoalHours}
                                                                onInput={(e) => {
                                                                        const n = Number.parseFloat(e.currentTarget.value)
                                                                        if (Number.isFinite(n) && n > 0) {
                                                                                appStore.getState().setDailyGoal(Math.min(24, Math.max(0.5, Math.round(n * 2) / 2)))
                                                                        }
                                                                }}
                                                                onBlur={() => flash()}
                                                                class="w-24 rounded-lg bg-white/5 border border-border px-3 py-1.5 text-sm tabular text-right outline-none focus:border-white/25"
                                                        />
                                                        <span class="text-xs text-muted-foreground">hrs / day</span>
                                                </div>
                                        </Row>
                                        <Row label="Countdown label" hint="Shown on the countdown widget (e.g. Exam Day, Final Test)">
                                                <input
                                                        value={app.countdownLabel}
                                                        onBlur={(e) => {
                                                                appStore.getState().setCountdown(e.currentTarget.value || 'Exam Day', app.customCountdownDate)
                                                                flash()
                                                        }}
                                                        class="w-44 rounded-lg bg-white/5 border border-border px-3 py-1.5 text-sm outline-none focus:border-white/25"
                                                />
                                        </Row>
                                        <Row label="Target exam date" hint="Used for the countdown widget">
                                                <input
                                                        type="date"
                                                        value={app.customCountdownDate}
                                                        onChange={onCountdownDate}
                                                        aria-invalid={countdownError() !== '' ? 'true' : 'false'}
                                                        class="flex items-center gap-2 text-sm rounded-lg bg-white/5 border border-border px-3 py-1.5 outline-none focus:border-white/25 [color-scheme:dark]"
                                                />
                                        </Row>
                                        <Show when={countdownError()}>
                                                <p role="alert" class="text-[12px] text-white/80 -mt-2">
                                                        {countdownError() === 'past' ? 'Pick a future date — the countdown can’t start in the past.' : 'Choose a date to count down to.'}
                                                </p>
                                        </Show>
                                </div>
                        </GlassCard>

                        {/* Notifications — wired to the real per-kind preferences */}
                        <GlassCard class="p-5">
                                <SectionTitle Ic={Bell} title="Notifications" />
                                <div class="flex flex-wrap items-center gap-2 mb-2">
                                        <span class={cn('text-[12px] px-2 py-1 rounded-full border', allMuted() ? 'bg-white/10 border-white/25 text-white' : 'bg-white/[0.03] border-border text-muted-foreground')}>
                                                {allMuted() ? 'All muted' : mutedCount() === 0 ? 'All kinds allowed' : `${mutedCount()} kind${mutedCount() === 1 ? '' : 's'} muted`}
                                        </span>
                                        <div class="ml-auto flex items-center gap-2">
                                                <button
                                                        onClick={() => {
                                                                appStore.getState().setAllNotifPrefs(true)
                                                                toast('All notification kinds allowed')
                                                                flash()
                                                        }}
                                                        class="rounded-full bg-white/5 border border-border px-3 py-1.5 text-xs hover:bg-white/10"
                                                >
                                                        Allow all
                                                </button>
                                                <button
                                                        onClick={() => {
                                                                appStore.getState().setAllNotifPrefs(false)
                                                                toast('All notification kinds muted', { description: 'New events will no longer reach the inbox.' })
                                                                flash()
                                                        }}
                                                        class="rounded-full bg-white/5 border border-border px-3 py-1.5 text-xs hover:bg-white/10"
                                                >
                                                        Mute all
                                                </button>
                                                <button
                                                        onClick={() => sendTestNotification()}
                                                        class="rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs font-medium hover:opacity-90"
                                                >
                                                        Send test
                                                </button>
                                        </div>
                                </div>
                                <p class="text-[12px] text-muted-foreground mb-1">
                                        Muted kinds never enter the inbox — past items are kept. The layers button keeps a kind always expanded instead of grouped.
                                </p>
                                <p class="text-[12px] uppercase tracking-wider text-muted-foreground mt-4 mb-0.5">Activity</p>
                                <For each={ACTIVITY_KINDS}>{(kind) => <KindRow kind={kind} />}</For>
                                <p class="text-[12px] uppercase tracking-wider text-muted-foreground mt-4 mb-0.5">Reminders &amp; updates</p>
                                <For each={REMINDER_KINDS}>{(kind) => <KindRow kind={kind} />}</For>
                        </GlassCard>

                        {/* Appearance */}
                        <GlassCard class="p-5">
                                <SectionTitle Ic={Sliders} title="Appearance" />
                                <div class="space-y-1">
                                        <Row label="Accent tint" hint="Re-colors the active pill, toggles and focus ring — Mono is the pure monochrome theme">
                                                <div class="flex items-center gap-2.5" role="group" aria-label="Accent tint">
                                                        <For each={ACCENTS}>
                                                                {(a) => {
                                                                        const active = () => app.accent === a.id
                                                                        return (
                                                                                <button
                                                                                        type="button"
                                                                                        aria-pressed={active() ? 'true' : 'false'}
                                                                                        aria-label={`Accent tint: ${a.label}`}
                                                                                        title={a.hint}
                                                                                        onClick={() => { appStore.getState().setAccent(a.id); flash() }}
                                                                                        class={cn(
                                                                                                'relative size-7 cursor-pointer rounded-full outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                                                                                                active() ? 'ring-2 ring-white ring-offset-2 ring-offset-background' : 'ring-1 ring-white/15'
                                                                                        )}
                                                                                        style={`background: ${a.swatch}`}
                                                                                >
                                                                                        <Show when={active()}>
                                                                                                {/* PORT-NOTE: the vendored lucide icon components take no
                                                                                                strokeWidth prop; the Tailwind arbitrary property overrides
                                                                                                the svg's stroke-width="2" attribute (same rendering). */}
                                                                                                <Check class="absolute inset-0 m-auto size-3.5 text-black/80 [stroke-width:3]" aria-hidden="true" />
                                                                                        </Show>
                                                                                        <span class="sr-only">{a.label}</span>
                                                                                </button>
                                                                        )
                                                                }}
                                                        </For>
                                                </div>
                                        </Row>
                                        <Row label="Interface density" hint="Compact tightens spacing, type and radii across the whole app">
                                                <Segmented
                                                        value={app.density}
                                                        onchange={(v) => {
                                                                appStore.getState().setDensity(v)
                                                                flash()
                                                        }}
                                                        options={DENSITY_OPTIONS}
                                                />
                                        </Row>
                                        <div>
                                                <div class="flex items-center justify-between mb-2">
                                                        <label class="text-sm" for="ui-scale">UI scale</label>
                                                        <span class="text-sm tabular text-primary">{app.uiScale}%</span>
                                                </div>
                                                <input
                                                        id="ui-scale"
                                                        type="range"
                                                        min={MIN_UI_SCALE}
                                                        max={MAX_UI_SCALE}
                                                        step={1}
                                                        value={app.uiScale}
                                                        aria-label="UI scale in percent"
                                                        onInput={(e) => appStore.getState().setUiScale(Number(e.currentTarget.value))}
                                                        onChange={() => flash()}
                                                        class="w-full accent-primary"
                                                />
                                                <div class="flex justify-between text-[12px] text-muted-foreground mt-1">
                                                        <span>{MIN_UI_SCALE}% (smallest)</span>
                                                        <span>{MAX_UI_SCALE}% (original size)</span>
                                                </div>
                                        </div>
                                        <Row label="Reduce motion" hint="Minimize animations and transitions across the app">
                                                <Toggle checked={app.reduceMotion} onchange={(v) => { appStore.getState().setReduceMotion(v); flash() }} label="Reduce motion" />
                                        </Row>
                                        <Row label="Reset appearance" hint="Restore default scale, density, tint and motion">
                                                <button
                                                        onClick={() => {
                                                                appStore.getState().resetAppearance()
                                                                flash()
                                                                toast('Appearance reset', { description: 'Scale, density, tint and motion are back to defaults.' })
                                                        }}
                                                        class="flex items-center gap-2 rounded-full bg-white/5 border border-border px-4 py-2 text-sm hover:bg-white/10"
                                                >
                                                        <RotateCcw class="size-4" /> Reset
                                                </button>
                                        </Row>
                                </div>
						</GlassCard>

						{/* Dashboard Layout & Board Editor */}
						<GlassCard class="p-5">
								<SectionTitle Ic={LayoutGrid} title="Dashboard Layout & Board Editor" />
								<p class="text-xs text-muted-foreground mb-4">
										Customize your Home dashboard mosaic. Add widgets, remove tiles, or reset to default layout instantly.
								</p>
								<div class="flex items-center gap-2 flex-wrap mb-4">
										<button
												onClick={() => setPickerOpen(true)}
												class="flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3.5 py-2 text-xs font-medium hover:opacity-90"
										>
												<Plus class="size-3.5" aria-hidden="true" /> Add widget
										</button>
										<button
												onClick={() => { app.setGridMode(!app.gridMode); flash() }}
												aria-pressed={app.gridMode ? 'true' : 'false'}
												class={cn(
														'flex items-center gap-1.5 rounded-full bg-white/5 border border-border px-3.5 py-2 text-xs hover:bg-white/10 transition-colors',
														app.gridMode && 'bg-white/15 text-primary border-white/25'
												)}
										>
												<PencilRuler class="size-3.5" aria-hidden="true" /> {app.gridMode ? 'Exit Edit mode' : 'Edit mode'}
										</button>
										<button
												onClick={() => {
														setConfirmSpec({
																icon: RotateCcw,
																title: 'Reset dashboard layout to defaults?',
																body: 'This replaces your current dashboard with the standard tile layout.',
																confirmLabel: 'Reset layout',
																action: () => {
																		app.resetWidgets()
																		toast('Layout reset', { description: 'The default dashboard layout is restored.' })
																		flash()
																}
														})
												}}
												class="flex items-center gap-1.5 rounded-full bg-white/5 border border-border px-3.5 py-2 text-xs hover:bg-white/10 transition-colors ml-auto"
										>
												<RotateCcw class="size-3.5" aria-hidden="true" /> Reset layout
										</button>
								</div>
								<div class="space-y-2">
										<p class="text-[12px] uppercase tracking-wider text-muted-foreground">Active dashboard tiles ({app.widgets.length})</p>
										<div class="space-y-1.5 max-h-60 overflow-y-auto scroll-thin pr-1">
												<For each={app.widgets}>
														{(w) => (
																<div class="flex items-center justify-between gap-2 rounded-xl border border-border bg-white/[0.03] px-3 py-2">
																		<div>
																				<p class="text-sm font-medium">{WIDGET_REGISTRY[w.type]?.title ?? w.type}</p>
																				<p class="text-[11px] text-muted-foreground">{w.type}</p>
																		</div>
																		<button
																				onClick={() => {
																						app.removeWidget(w.id)
																						toast('Widget removed', { description: WIDGET_REGISTRY[w.type]?.title ?? w.type })
																						flash()
																				}}
																				class="grid size-7 place-items-center rounded-lg bg-white/5 text-muted-foreground hover:bg-destructive/20 hover:text-destructive transition-colors"
																				aria-label={`Remove ${WIDGET_REGISTRY[w.type]?.title ?? w.type}`}
																		>
																				<X class="size-3.5" />
																		</button>
																</div>
														)}
												</For>
										</div>
								</div>
						</GlassCard>

						{/* Add widget picker modal */}
						<Show when={pickerOpen()}>
								<div
										class="fixed inset-0 z-[80] grid place-items-center bg-black/50 backdrop-blur-sm p-4"
										onClick={(e) => {
												if (e.target === e.currentTarget) setPickerOpen(false)
										}}
										role="presentation"
								>
										<GlassCard strong role="dialog" aria-modal="true" aria-label="Add a widget" tabindex={-1} class="w-[min(560px,92vw)] p-5">
												<div class="flex items-center justify-between mb-4">
														<p class="text-sm font-medium">Add a widget</p>
														<button onClick={() => setPickerOpen(false)} class="text-muted-foreground hover:text-foreground" aria-label="Close"><X class="size-4" aria-hidden="true" /></button>
												</div>
												<div class="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2 max-h-[50vh] overflow-y-auto scroll-thin">
														<For each={Object.entries(WIDGET_REGISTRY)}>
																{([type, def]) => (
																		<button
																				onClick={() => {
																						app.addWidget(type)
																						toast(def.title, { description: 'Added to your dashboard mosaic.' })
																						setPickerOpen(false)
																						flash()
																				}}
																				class="rounded-xl border border-border bg-white/5 p-3 text-left hover:bg-white/10 hover:border-primary/40 transition-colors"
																		>
																				<p class="text-[13px] font-medium truncate">{def.title}</p>
																				<p class="text-[12px] text-muted-foreground mt-0.5">Click to add</p>
																		</button>
																)}
														</For>
												</div>
										</GlassCard>
								</div>
						</Show>

                        {/* App — native-style install story (Task 25): status, one-click
                        install when the browser offers the prompt, platform guidance
                        when it doesn't (iOS), and the offline guarantee. */}
                        <GlassCard class="p-5">
                                <SectionTitle Ic={Smartphone} title="App" />
                                <div class="space-y-1">
                                        <Row
                                                label="App status"
                                                hint={installed()
                                                        ? 'Delta is installed — it opens in its own window, outside the browser tab'
                                                        : 'Running in a browser tab — install to open Delta full-screen like a native app'}
                                        >
                                                <span
                                                        class={cn(
                                                                'text-[12px] px-2.5 py-1 rounded-full border shrink-0',
                                                                installed() ? 'bg-primary/15 border-primary/30 text-primary' : 'bg-white/[0.03] border-border text-muted-foreground'
                                                        )}
                                                >
                                                        {installed() ? 'Installed' : 'In browser'}
                                                </span>
                                        </Row>
                                        <Row
                                                label="Install as an app"
                                                hint={installed()
                                                        ? 'Already installed on this device'
                                                        : inst.canPrompt
                                                                ? 'One click — Delta gets its own window, home-screen icon and offline shell'
                                                                : inst.platform === 'ios'
                                                                        ? 'On iPhone/iPad: tap the Share icon in Safari, then “Add to Home Screen”'
                                                                        : inst.platform === 'android'
                                                                                ? 'Use Chrome’s ⋮ menu → “Install app” (or “Add to Home screen”)'
                                                                                : 'Use your browser menu → “Install Delta” (or the install icon in the address bar)'}
                                        >
                                                <Show when={installed()} fallback={
                                                        <Show when={inst.canPrompt} fallback={
                                                                <span class="text-[12px] text-muted-foreground shrink-0 max-w-[15rem] text-right leading-relaxed">
                                                                        {inst.platform === 'ios' ? 'Share → Add to Home Screen' : 'Browser menu → Install'}
                                                                </span>
                                                        }>
                                                                <button
                                                                        onClick={async () => {
                                                                                const res = await inst.install()
                                                                                if (res === 'accepted') {
                                                                                        toast('Delta installed', { description: 'Find it on your home screen or taskbar.' })
                                                                                } else if (res === 'dismissed') {
                                                                                        toast('Install dismissed', { description: 'You can install anytime from here.' })
                                                                                }
                                                                                flash()
                                                                        }}
                                                                        class="flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90"
                                                                >
                                                                        <Download class="size-4" /> Install
                                                                </button>
                                                        </Show>
                                                }>
                                                        <span class="grid place-items-center size-8 rounded-full bg-primary/15 border border-primary/30 text-primary shrink-0">
                                                                <Check class="size-4" />
                                                        </span>
                                                </Show>
                                        </Row>
                                        <Row label="Works offline" hint="The app shell and your local data — notes, scores, streak — open with no network.">
                                                <span class="grid place-items-center size-8 rounded-full bg-white/[0.03] border border-border text-muted-foreground shrink-0">
                                                        <Wifi class="size-4" />
                                                </span>
                                        </Row>
                                </div>
                        </GlassCard>

                        {/* Dashboard & Curriculum */}
                        <GlassCard class="p-5">
                                <SectionTitle Ic={Layout} title="Dashboard &amp; Curriculum" />
                                <Row
                                        label="Interactive setup guide"
                                        hint={`${app.profile.examName || 'Custom goal'} · ${app.subjects.length} subject${app.subjects.length === 1 ? '' : 's'} active`}
                                >
                                        <button
                                                onClick={() => appStore.getState().openOnboarding(0)}
                                                class="flex items-center gap-2 rounded-full bg-white/5 border border-border px-4 py-2 text-sm hover:bg-white/10"
                                        >
                                                <Sparkles class="size-4 text-primary" /> Start Guide
                                        </button>
                                </Row>
                                {/* The old dashboard-header "Customize" affordance now lives here */}
                                <Row label="Customize dashboard" hint="Add widgets, drag, resize & arrange your dashboard layout">
                                        <button
                                                onClick={() => appStore.getState().setTab('playground')}
                                                class="flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90"
                                        >
                                                <Sparkles class="size-4" /> Customize
                                        </button>
                                </Row>
                                <Row label="Reset widget layout" hint="Restore the default home dashboard arrangement">
                                        <button
                                                onClick={() => askResetWidgets()}
                                                class="flex items-center gap-2 rounded-full bg-white/5 border border-border px-4 py-2 text-sm hover:bg-white/10"
                                        >
                                                <RotateCcw class="size-4" /> Reset Layout
                                        </button>
                                </Row>
                        </GlassCard>

                        {/* Packages — the simulated local registry: enable/disable, updates,
                        rollbacks, dependency warnings (master-spec §9). */}
                        <PackagesPanel />

                        {/* Data — export / import full local state */}
                        <GlassCard class="p-5">
                                <SectionTitle Ic={Database} title="Data" />
                                <Row label="Export backup" hint="Download every note, score, point and preference as a JSON file">
                                        <button
                                                onClick={() => exportBackup()}
                                                class="flex items-center gap-2 rounded-full bg-white/5 border border-border px-4 py-2 text-sm hover:bg-white/10"
                                        >
                                                <Download class="size-4" /> Export
                                        </button>
                                </Row>
                                <Row label="Import backup" hint="Restore from a previously exported Project Delta JSON file">
                                        <button
                                                onClick={() => fileRef?.click()}
                                                class="flex items-center gap-2 rounded-full bg-white/5 border border-border px-4 py-2 text-sm hover:bg-white/10"
                                        >
                                                <Upload class="size-4" /> Import
                                        </button>
                                        <input ref={(el) => { fileRef = el }} type="file" accept="application/json,.json" hidden onChange={onImportFile} />
                                </Row>
                        </GlassCard>

                        {/* Snapshot slots — named slots holding the ENTIRE local state, restorable in this browser */}
                        <GlassCard class="p-5">
                                <SectionTitle Ic={Cloud} title="Save Slots" />
                                <Row
                                        label="Slot index"
                                        hint={`Up to ${MAX_SLOTS} named snapshots, plus the daily “auto” slot. Each stores your full progress — points, streak, notes, widgets, preferences.`}
                                >
                                        <span
                                                class={cn(
                                                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px]',
                                                        'bg-white/[0.04] border-border text-muted-foreground'
                                                )}
                                        >
                                                <Switch>
                                                        <Match when={cloudState() === 'busy'}>
                                                                <RefreshCw class="size-3 animate-spin" /> Working…
                                                        </Match>
                                                        <Match when={cloudSlots() === null}>
                                                                Checking…
                                                        </Match>
                                                        <Match when={cloudSlots()} keyed>
                                                                {(slots) => (
                                                                        <>
                                                                                <Cloud class="size-3 text-primary" />
                                                                                <span class="tabular">{slots.filter((s) => s.slot !== 'auto').length}</span> / {MAX_SLOTS} slots
                                                                        </>
                                                                )}
                                                        </Match>
                                                </Switch>
                                        </span>
                                </Row>
                                <Row label="Save snapshot" hint="Writes the full app state to the “default” slot — latest wins">
                                        <button
                                                onClick={() => saveSnapshotToCloud('default')}
                                                disabled={cloudState() === 'busy'}
                                                class="flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-40 disabled:pointer-events-none"
                                        >
                                                <CloudUpload class="size-4" /> Save now
                                        </button>
                                </Row>
                                <Row
                                        label="Auto-save daily"
                                        hint={app.autoCloudSave
                                                ? app.lastAutoSaveAt
                                                        ? `On — the “auto” slot refreshes once per day while the app is open · last ${formatRelTime(app.lastAutoSaveAt)}`
                                                        : 'On — the first “auto” snapshot is written within moments'
                                                : 'Once a day, while the app is open, into the reserved “auto” slot'}
                                >
                                        <Toggle
                                                checked={app.autoCloudSave}
                                                label="Auto-save daily"
                                                onchange={(v) => {
                                                        appStore.getState().setAutoCloudSave(v)
                                                        if (v) {
                                                                // First snapshot immediately, then the layout's 30 s poll keeps it
                                                                // daily. runAutoCloudSave toasts its own success — no double toast.
                                                                runAutoCloudSave(true).then(() => refreshCloudSlots())
                                                        } else {
                                                                toast('Auto-save off', { description: 'The “auto” slot stops refreshing (its last snapshot is kept).' })
                                                                void refreshCloudSlots()
                                                        }
                                                        flash()
                                                }}
                                        />
                                </Row>
                                <Row label="Save as new slot" hint="Name it after a milestone, e.g. “pre-mocks” or “revision-2”">
                                        <div class="flex items-center gap-2">
                                                <input
                                                        value={newSlotName()}
                                                        onInput={(e) => setNewSlotName(e.currentTarget.value)}
                                                        onKeyDown={(e) => {
                                                                if (e.key === 'Enter') saveAsNewSlot()
                                                        }}
                                                        maxlength={40}
                                                        placeholder="slot name"
                                                        aria-label="New cloud slot name"
                                                        class="w-36 sm:w-44 rounded-full bg-white/5 border border-border px-3.5 py-2 text-sm outline-none placeholder:text-muted-foreground/70 focus:border-white/25 focus:bg-white/[0.07] transition-colors"
                                                />
                                                <button
                                                        onClick={() => saveAsNewSlot()}
                                                        disabled={cloudState() === 'busy'}
                                                        aria-label="Save snapshot as a new named slot"
                                                        class="grid place-items-center size-9 rounded-full bg-white/5 border border-border text-foreground hover:bg-white/10 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                                                >
                                                        <CloudUpload class="size-4" />
                                                </button>
                                        </div>
                                </Row>

                                {/* Slot list — every stored snapshot with one-tap load / delete */}
                                <div class="mt-3 rounded-xl border border-border overflow-hidden bg-white/[0.02]">
                                        <div class="flex items-center justify-between px-3.5 py-2 border-b border-border/60">
                                                <p class="text-[12px] uppercase tracking-wider text-muted-foreground">Saved snapshots</p>
                                                <button
                                                        onClick={() => void refreshCloudSlots()}
                                                        aria-label="Refresh slot index"
                                                        class="grid place-items-center size-6 rounded-full text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors"
                                                >
                                                        <RefreshCw class="size-3" />
                                                </button>
                                        </div>
                                        <div class="max-h-64 overflow-y-auto scroll-area divide-y divide-border/50">
                                                <Switch>
                                                        <Match when={cloudSlots() === null}>
                                                                <p class="px-3.5 py-4 text-sm text-muted-foreground">Checking…</p>
                                                        </Match>
                                                        <Match when={cloudSlots() !== null && cloudSlots()!.length === 0}>
                                                                <div class="px-3.5 py-6 flex flex-col items-center gap-1.5 text-center">
                                                                        <CloudOff class="size-5 text-muted-foreground/60" />
                                                                        <p class="text-sm text-muted-foreground">No snapshots yet</p>
                                                                        <p class="text-[12px] text-muted-foreground/70">Save your first snapshot above — it stays in this browser.</p>
                                                                </div>
                                                        </Match>
                                                        <Match when={cloudSlots()} keyed>
                                                                {(slots) => (
                                                                        <For each={slots}>
                                                                                {(s) => (
                                                                                        <div class="group flex items-center gap-3 px-3.5 py-2.5 hover:bg-white/[0.04] transition-colors">
                                                                                                <div class="min-w-0 flex-1">
                                                                                                        <p class="text-sm font-medium truncate flex items-center gap-1.5">
                                                                                                                {s.slot}
                                                                                                                <Show when={s.slot === 'default'}>
                                                                                                                        <span class="shrink-0 rounded-full bg-white/10 border border-white/15 px-1.5 py-px text-[12px] uppercase tracking-wide text-white/70">
                                                                                                                                main
                                                                                                                        </span>
                                                                                                                </Show>
                                                                                                                <Show when={s.slot === 'auto'}>
                                                                                                                        <span class="shrink-0 inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-1.5 py-px text-[12px] uppercase tracking-wide text-white/70">
                                                                                                                                <span class="size-1 rounded-full bg-primary animate-pulse"></span>
                                                                                                                                auto
                                                                                                                        </span>
                                                                                                                </Show>
                                                                                                        </p>
                                                                                                        <p class="text-[12px] text-muted-foreground tabular">
                                                                                                                {(s.bytes / 1024).toFixed(1)} KB · Saved {formatRelTime(s.updatedAt)}
                                                                                                        </p>
                                                                                                </div>
                                                                                                <button
                                                                                                        onClick={() => loadSnapshotFromCloud(s.slot)}
                                                                                                        disabled={cloudState() === 'busy'}
                                                                                                        aria-label={`Load snapshot ${s.slot}`}
                                                                                                        class="flex items-center gap-1.5 rounded-full bg-white/5 border border-border px-3 py-1.5 text-xs hover:bg-white/10 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                                                                                                >
                                                                                                        <CloudDownload class="size-3.5" /> Load
                                                                                                </button>
                                                                                                <button
                                                                                                        onClick={() => deleteCloudSave(s.slot)}
                                                                                                        disabled={cloudState() === 'busy'}
                                                                                                        aria-label={`Delete snapshot ${s.slot}`}
                                                                                                        class="grid place-items-center size-8 rounded-full text-muted-foreground hover:text-white hover:bg-white/10 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                                                                                                >
                                                                                                        <Trash2 class="size-3.5" />
                                                                                                </button>
                                                                                        </div>
                                                                                )}
                                                                        </For>
                                                                )}
                                                        </Match>
                                                </Switch>
                                        </div>
                                </div>
                        </GlassCard>

                        {/* Danger */}
                        <GlassCard class="p-5 border-white/25">
                                <SectionTitle Ic={Trash2} title="Danger Zone" iconClass="size-4 text-white" />
                                <Row label="Clear all local data" hint="Resets progress, notes, and test history on this device">
                                        <button
                                                onClick={() => askClearData()}
                                                class="rounded-full bg-white text-black border border-white px-4 py-2 text-sm font-medium hover:bg-white/85 transition-colors"
                                        >
                                                Clear Data
                                        </button>
                                </Row>
                        </GlassCard>

                        {/* Confirm dialog — destructive / overwrite actions ask first (CONTRACT).
                        Centered card on desktop, near-full-width on phones. Esc + Cancel + backdrop
                        click all cancel; the confirm button runs the pre-built action. */}
                        {/* PORT-NOTE: the `svelte-ignore a11y_click_events_have_key_events`
                        directive is Svelte-compiler-specific and has no Solid counterpart. */}
                        <Show when={confirmSpec()} keyed>
                                {(spec) => {
                                        const ConfirmIcon = spec.icon
                                        return (
                                                <div
                                                        class="fixed inset-0 z-[100] grid place-items-center bg-black/60 backdrop-blur-sm p-4"
                                                        onClick={() => setConfirmSpec(null)}
                                                        role="dialog"
                                                        aria-modal="true"
                                                        aria-label={spec.title}
                                                        tabindex="-1"
                                                >
                                                        <div
                                                                class="w-[min(420px,92vw)] glass-strong rounded-2xl elev-3 p-5"
                                                                onClick={(e) => e.stopPropagation()}
                                                                role="presentation"
                                                        >
                                                                <div class="flex items-start gap-3">
                                                                        <span class="grid place-items-center size-10 rounded-xl bg-white/5 border border-border text-muted-foreground shrink-0">
                                                                                <ConfirmIcon class="size-4" />
                                                                        </span>
                                                                        <div class="min-w-0">
                                                                                <p class="text-sm font-medium">{spec.title}</p>
                                                                                <p class="text-xs text-muted-foreground mt-1 leading-relaxed">{spec.body}</p>
                                                                        </div>
                                                                </div>
                                                                <div class="flex justify-end gap-2 mt-5">
                                                                        <button
                                                                                ref={(el) => { confirmCancelRef = el }}
                                                                                onClick={() => setConfirmSpec(null)}
                                                                                class="rounded-full px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground bg-white/5 border border-border transition-colors"
                                                                        >
                                                                                Cancel
                                                                        </button>
                                                                        <button
                                                                                onClick={() => {
                                                                                        const act = confirmSpec()?.action
                                                                                        setConfirmSpec(null)
                                                                                        act?.()
                                                                                }}
                                                                                class="rounded-full px-4 py-2 text-xs font-medium bg-white text-black hover:opacity-90 transition-opacity"
                                                                        >
                                                                                {spec.confirmLabel}
                                                                        </button>
                                                                </div>
                                                        </div>
                                                </div>
                                        )
                                }}
                        </Show>
                </>
        )
}
