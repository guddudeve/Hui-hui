// ============================================================================
// FOCUS SERVICE — the studio layer around the store's pomodoro core (§11F).
// ----------------------------------------------------------------------------
// The STORE already owns the running focus block (focusLenMin / focusLeft /
// focusRunning + startFocus / pauseFocus / resetFocus / setFocusLen / tickFocus)
// and its completion accounting (hoursToday, heatmap, notification, toast).
// This service adds everything AROUND it without duplicating a single credit:
//
//  - Mode presets (FocusModePreset contract), applied to the store's focusLenMin
//    (guarded — never mid-run).
//  - Wall-clock block accounting: ONE module-level `appStore.subscribe` observes
//    every start / pause / resume / reset that flows through the store (whoever
//    drove it — this page or the dashboard widget) and keeps an open-block
//    ledger of timestamps, so history's actualMin derives from WALL CLOCK,
//    never from tick counts. A sleeping or throttled tab can never corrupt it.
//  - Break phase (service-owned, NOT the store timer): auto-started when the
//    store completes a block (focusSessionsTotal increments), counted down with
//    the breakStartedAt + breakAccumMs pattern so it survives tab switches.
//  - Session history (FocusSessionRecord) persisted through the versioned
//    storage area `delta:focus:sessions@v1`, capped at 100, newest first.
//    Early-stopped blocks log completed:false with their real elapsed time.
//  - `focus:completed` on the global bus + derived stats for the studio UI.
// ============================================================================
import { createStore, flush } from 'solid-js'
import { appStore, type DeltaState } from '@/state/store'
import { storageArea } from '@/platform/core/storage'
import { deltaBus } from '@/platform/core/event-bus'
import { logger } from '@/platform/core/logger'
import type { FocusModeId, FocusModePreset, FocusSessionRecord } from '@/api/contracts/entities'

const log = logger.scoped('focus-service')

// --- Mode presets (contract: FocusModePreset) ----------------------------------

export const FOCUS_PRESETS: FocusModePreset[] = [
        {
                id: 'deep',
                label: 'Deep Work',
                focusMin: 50,
                breakMin: 10,
                description: 'One long immersion block, then a full reset.',
        },
        {
                id: 'standard',
                label: 'Standard',
                focusMin: 25,
                breakMin: 5,
                description: 'The classic pomodoro rhythm.',
        },
        {
                id: 'quick',
                label: 'Quick',
                focusMin: 15,
                breakMin: 3,
                description: 'A short sprint for warm-ups and low-energy days.',
        },
]

export const MODE_LABELS: Record<FocusModeId, string> = {
        deep: 'Deep Work',
        standard: 'Standard',
        quick: 'Quick',
        custom: 'Custom',
}

/** Resolve the live preset for a mode — Custom mirrors the store's focusLenMin
 *  and the user-set break length (1–15) instead of a fixed pair. */
export function presetFor(mode: FocusModeId, focusLenMin: number, customBreakMin: number): FocusModePreset {
        if (mode === 'custom') {
                return {
                        id: 'custom',
                        label: 'Custom',
                        focusMin: clampInt(focusLenMin, 1, 240),
                        breakMin: clampInt(customBreakMin, 1, 15),
                        description: 'Your own mix of block and break.',
                }
        }
        const standard = FOCUS_PRESETS.find((p) => p.id === 'standard')
        return FOCUS_PRESETS.find((p) => p.id === mode) ?? standard ?? presetFor('custom', focusLenMin, customBreakMin)
}

// --- Session history (versioned storage area) ----------------------------------

const HISTORY_CAP = 100
/** Sub-30s blocks are noise (accidental resets), not sessions — dropped. */
const PARTIAL_MIN_MS = 30_000

const historyArea = storageArea<FocusSessionRecord[]>('focus:sessions', 1)

function isStoredRecord(v: unknown): v is FocusSessionRecord {
        if (typeof v !== 'object' || v === null) return false
        const r = v as Record<string, unknown>
        return (
                typeof r.id === 'string' &&
                (r.kind === 'focus' || r.kind === 'break') &&
                (r.mode === 'deep' || r.mode === 'standard' || r.mode === 'quick' || r.mode === 'custom') &&
                typeof r.startedAt === 'number' &&
                typeof r.endedAt === 'number' &&
                typeof r.plannedMin === 'number' &&
                typeof r.actualMin === 'number' &&
                typeof r.completed === 'boolean'
        )
}

// --- Service-owned reactive state ----------------------------------------------

// Boot honesty: if the persisted store length matches a preset, open in that
// mode; anything else (e.g. 45m set from the dashboard widget) opens as Custom.
const bootLen = appStore.getState().focusLenMin
const bootMode: FocusModeId = FOCUS_PRESETS.find((p) => p.focusMin === bootLen)?.id ?? 'custom'

const storedHistory = historyArea.get()
const initialHistory: FocusSessionRecord[] = Array.isArray(storedHistory) ? storedHistory.filter(isStoredRecord) : []

export const [focusStudio, setFocusStudio] = createStore({
        /** Active mode preset id (the studio's own slice — the store has none). */
        mode: bootMode,
        /** Custom-mode break length, user-set 1–15 (Custom's focus length lives in
         *  the store's focusLenMin — one source of truth for block length). */
        customBreakMin: 5,
        /** Service-owned break countdown (never the store timer). lenMs 0 = no break. */
        break: {
                running: false,
                startedAt: 0,
                lenMs: 0,
                accumMs: 0,
                lastAt: null as number | null,
                mode: 'standard' as FocusModeId,
        },
        /** Newest-first session history (focus + break records), capped at 100. */
        history: initialHistory,
})

// --- Open-block ledger (wall-clock accounting) ----------------------------------
// Not reactive on purpose: nothing renders from it — it exists so history can
// derive actualMin from timestamps instead of counting store ticks.

interface OpenBlock {
        mode: FocusModeId
        plannedMin: number
        startedAt: number
        /** Milliseconds the block actually spent RUNNING (pause intervals excluded). */
        accumMs: number
        /** Wall-clock stamp of the last resume; null while paused. */
        lastResumeAt: number | null
}

let block: OpenBlock | null = null

// ONE module-level subscription. It sees every focus transition from every
// driver (this page's controls, the dashboard widget, day rollover, restores).
let seen = {
        running: appStore.getState().focusRunning,
        focusLeft: appStore.getState().focusLeft,
        lenMin: appStore.getState().focusLenMin,
        total: appStore.getState().focusSessionsTotal,
}

appStore.subscribe((s) => {
        const totalIncreased = s.focusSessionsTotal > seen.total

        if (totalIncreased && (block !== null || s.focusSessionsTotal === seen.total + 1)) {
                // tickFocus completed a block — the only writer that increments the
                // total. The exact-+1 guard (when no block is open) keeps bulk restores
                // or rehydrations that jump the counter from fabricating sessions.
                handleCompletion(s)
        } else if (seen.running && !s.focusRunning) {
                // Pause or reset-while-running — close the running interval first so the
                // ledger freezes at the moment of the pause.
                if (block && block.lastResumeAt !== null) {
                        block.accumMs += Date.now() - block.lastResumeAt
                        block.lastResumeAt = null
                }
                // A mid-run reset snaps focusLeft back to full — the open block was
                // abandoned mid-flight, so it logs now as a partial.
                if (block && s.focusLeft !== seen.focusLeft && s.focusLeft === s.focusLenMin * 60) {
                        closeBlockAsPartial()
                }
        } else if (!seen.running && s.focusRunning) {
                if (block) {
                        // resume of the paused open block
                        if (block.lastResumeAt === null) block.lastResumeAt = Date.now()
                } else {
                        // a fresh block began (this page, the widget, or a restored run)
                        block = {
                                mode: focusStudio.mode,
                                plannedMin: s.focusLenMin,
                                startedAt: Date.now(),
                                accumMs: 0,
                                lastResumeAt: Date.now(),
                        }
                }
        } else if (!s.focusRunning && block && block.lastResumeAt === null) {
                // Still paused: a changed focusLeft means the block was reset or its
                // length re-planned from elsewhere — either way it is abandoned.
                if (s.focusLeft !== seen.focusLeft) closeBlockAsPartial()
        }

        // Mode honesty: while idle with no open block, a focusLenMin change that
        // came from OUTSIDE the studio (dashboard widget pills, a restore, a
        // migration) re-anchors the active mode so the phase label and the ring
        // can never disagree. Studio-driven changes land on the same value.
        if (!s.focusRunning && block === null && s.focusLenMin !== seen.lenMin) {
                const match = FOCUS_PRESETS.find((p) => p.focusMin === s.focusLenMin)
                const mode = match?.id ?? (s.focusLenMin >= 1 ? 'custom' : focusStudio.mode)
                setFocusStudio((d) => {
                        d.mode = mode
                })
        }

        seen = { running: s.focusRunning, focusLeft: s.focusLeft, lenMin: s.focusLenMin, total: s.focusSessionsTotal }
})

// --- Block lifecycle handlers ---------------------------------------------------

function handleCompletion(s: DeltaState): void {
        const plannedMin = block ? block.plannedMin : s.focusLenMin
        const mode: FocusModeId = block ? block.mode : focusStudio.mode
        const startedAt = block ? block.startedAt : Date.now() - plannedMin * 60_000
        logRecord({
                kind: 'focus',
                mode,
                startedAt,
                endedAt: Date.now(),
                plannedMin,
                actualMin: plannedMin,
                completed: true,
        })
        block = null
        deltaBus.emit('focus:completed', { minutes: plannedMin, mode })
        log.info(`block completed — ${plannedMin}m ${mode}; auto-starting break`)
        startBreak(breakMinFor(mode), mode)
}

function closeBlockAsPartial(): void {
        if (!block) return
        if (block.lastResumeAt !== null) {
                block.accumMs += Date.now() - block.lastResumeAt
                block.lastResumeAt = null
        }
        const elapsedMs = block.accumMs
        if (elapsedMs >= PARTIAL_MIN_MS) {
                logRecord({
                        kind: 'focus',
                        mode: block.mode,
                        startedAt: block.startedAt,
                        endedAt: Date.now(),
                        plannedMin: block.plannedMin,
                        actualMin: Math.round(elapsedMs / 60_000),
                        completed: false,
                })
                log.debug(`partial block closed — ${Math.round(elapsedMs / 60_000)}m of ${block.plannedMin}m`)
        }
        block = null
}

// --- History --------------------------------------------------------------------

function newId(): string {
        try {
                return crypto.randomUUID()
        } catch {
                return `fs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
        }
}

function logRecord(r: Omit<FocusSessionRecord, 'id'>): void {
        const record: FocusSessionRecord = { id: newId(), ...r }
        const next = [record, ...focusStudio.history].slice(0, HISTORY_CAP)
        historyArea.set(next)
        setFocusStudio((d) => {
                d.history = next
        })
}

// --- Break phase (service-owned countdown) ---------------------------------------

let breakTicker: ReturnType<typeof setInterval> | null = null

function startBreakTicker(): void {
        if (breakTicker !== null) return
        breakTicker = setInterval(() => tickBreak(), 1000)
}

function stopBreakTicker(): void {
        if (breakTicker === null) return
        clearInterval(breakTicker)
        breakTicker = null
}

function breakMinFor(mode: FocusModeId): number {
        const preset = FOCUS_PRESETS.find((p) => p.id === mode)
        if (preset) return preset.breakMin
        return clampInt(focusStudio.customBreakMin, 1, 15)
}

function startBreak(breakMin: number, mode: FocusModeId): void {
        // A break still open (a new block completed while one lingered) logs as skipped.
        finishBreak(false)
        const minutes = clampInt(breakMin, 1, 15)
        setFocusStudio((d) => {
                d.break = {
                        running: true,
                        startedAt: Date.now(),
                        lenMs: minutes * 60_000,
                        accumMs: 0,
                        lastAt: Date.now(),
                        mode,
                }
        })
        startBreakTicker()
        log.debug(`break started — ${minutes}m ${mode}`)
}

function finishBreak(completed: boolean): void {
        const b = focusStudio.break
        if (b.lenMs <= 0) return // no open break
        stopBreakTicker()
        // Reads commit on flush in Solid — derive elapsedMs from the snapshot the
        // same way the original's in-place mutations did before the reset.
        const elapsedMs = b.running && b.lastAt !== null ? b.accumMs + (Date.now() - b.lastAt) : b.accumMs
        if (completed || elapsedMs >= PARTIAL_MIN_MS) {
                logRecord({
                        kind: 'break',
                        mode: b.mode,
                        startedAt: b.startedAt,
                        endedAt: Date.now(),
                        plannedMin: Math.round(b.lenMs / 60_000),
                        actualMin: Math.round(elapsedMs / 60_000),
                        completed,
                })
        }
        setFocusStudio((d) => {
                d.break = { running: false, startedAt: 0, lenMs: 0, accumMs: 0, lastAt: null, mode: b.mode }
        })
}

/** Advance the break countdown by wall clock. Safe to call any time — a no-op
 *  unless a break is running. Also used by the page on tab wake so a sleeping
 *  tab never desynchronizes the accounting. */
export function tickBreak(): void {
        const b = focusStudio.break
        if (!b.running || b.lastAt === null) return
        const now = Date.now()
        const accumMs = b.accumMs + (now - b.lastAt)
        setFocusStudio((d) => {
                d.break.accumMs = accumMs
                d.break.lastAt = now
        })
        if (accumMs >= b.lenMs) {
                flush() // commit the accumulator before finishBreak re-reads the store
                finishBreak(true)
        }
}

export function pauseBreak(): void {
        const b = focusStudio.break
        if (!b.running || b.lastAt === null) return
        const accumMs = b.accumMs + (Date.now() - b.lastAt)
        setFocusStudio((d) => {
                d.break.accumMs = accumMs
                d.break.lastAt = null
                d.break.running = false
        })
        stopBreakTicker()
}

export function resumeBreak(): void {
        const b = focusStudio.break
        if (b.running || b.lenMs <= 0 || b.accumMs >= b.lenMs) return
        setFocusStudio((d) => {
                d.break.lastAt = Date.now()
                d.break.running = true
        })
        startBreakTicker()
}

/** End the break now — it logs as a skipped (partial) record and the studio
 *  returns to the ready state. */
export function skipBreak(): void {
        finishBreak(false)
}

// --- Mode actions -----------------------------------------------------------------

/** Select a mode preset. Fixed presets write their focusMin to the store
 *  (never mid-run — the UI disables the picker then, and the service guards
 *  again here). Switching while paused abandons the partial block: the store
 *  subscription sees focusLeft re-planned and logs it as a partial. */
export function selectMode(id: FocusModeId): void {
        if (id === focusStudio.mode) return
        setFocusStudio((d) => {
                d.mode = id
        })
        const preset = FOCUS_PRESETS.find((p) => p.id === id)
        if (!preset) return // Custom: length is edited through the store inputs
        const s = appStore.getState()
        if (s.focusRunning) return
        s.setFocusLen(preset.focusMin)
}

/** Custom-mode focus length — lives in the store's focusLenMin (single source
 *  of truth for block length), clamped to 5–120. */
export function setCustomFocusMin(min: number): void {
        if (!Number.isFinite(min)) return
        const v = clampInt(min, 5, 120)
        const s = appStore.getState()
        if (s.focusRunning || s.focusLenMin === v) return
        s.setFocusLen(v)
}

/** Custom-mode break length, clamped to 1–15. */
export function setCustomBreakMin(min: number): void {
        if (!Number.isFinite(min)) return
        const v = clampInt(min, 1, 15)
        setFocusStudio((d) => {
                d.customBreakMin = v
        })
}

// --- Derived stats (pure — recomputed by the page in a memo) -----------------------

export interface FocusDayPoint {
        key: string
        label: string
        minutes: number
        isToday: boolean
}

export interface FocusStats {
        todayMin: number
        weekMin: number
        /** Average completed block length in minutes (0 when none). */
        avgMin: number
        /** Highest focus-minutes day in the last 30 days (null when none). */
        bestDay: { label: string; minutes: number } | null
        /** Consecutive days with ≥1 completed session, ending today or yesterday. */
        streakDays: number
        /** Last 7 days, oldest first — bars for the mini chart. */
        series: FocusDayPoint[]
}

const DAY_MS = 86_400_000
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

function dayKey(ts: number): string {
        const d = new Date(ts)
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function weekdayOf(ts: number): string {
        const d = new Date(ts)
        return WEEKDAYS[d.getDay()] ?? ''
}

function monthDayOf(ts: number): string {
        const d = new Date(ts)
        return `${MONTHS[d.getMonth()] ?? ''} ${d.getDate()}`
}

export function deriveFocusStats(records: FocusSessionRecord[]): FocusStats {
        // Plain records (not Map/Set): this is a pure derive — the collections are
        // transient scratch space, never reactive state.
        const perDay: Record<string, number> = {}
        for (const r of records) {
                if (r.kind !== 'focus') continue // breaks never count toward focus stats
                const k = dayKey(r.endedAt)
                perDay[k] = (perDay[k] ?? 0) + Math.max(0, r.actualMin)
        }

        const now = Date.now()
        const todayKey = dayKey(now)

        const series: FocusDayPoint[] = []
        for (let i = 6; i >= 0; i--) {
                const ts = now - i * DAY_MS
                series.push({
                        key: dayKey(ts),
                        label: weekdayOf(ts),
                        minutes: perDay[dayKey(ts)] ?? 0,
                        isToday: i === 0,
                })
        }

        const todayMin = perDay[todayKey] ?? 0
        const weekMin = series.reduce((a, p) => a + p.minutes, 0)

        const completed = records.filter((r) => r.kind === 'focus' && r.completed)
        const avgMin = completed.length
                ? Math.round(completed.reduce((a, r) => a + Math.max(0, r.actualMin), 0) / completed.length)
                : 0

        let bestDay: FocusStats['bestDay'] = null
        for (let i = 0; i < 30; i++) {
                const ts = now - i * DAY_MS
                const minutes = perDay[dayKey(ts)] ?? 0
                if (minutes > 0 && (bestDay === null || minutes > bestDay.minutes)) {
                        bestDay = { label: monthDayOf(ts), minutes }
                }
        }

        // Anchor on today when it has a completed session, else yesterday; if
        // neither qualifies the streak is 0. Then walk backwards day by day.
        const completedDays: Record<string, boolean> = {}
        for (const r of completed) completedDays[dayKey(r.endedAt)] = true
        let streakDays = 0
        let offset = completedDays[todayKey] === true ? 0 : 1
        while (completedDays[dayKey(now - offset * DAY_MS)] === true) {
                streakDays++
                offset++
        }

        return { todayMin, weekMin, avgMin, bestDay, streakDays, series }
}

// --- helpers ------------------------------------------------------------------------

function clampInt(v: number, min: number, max: number): number {
        return Math.min(max, Math.max(min, Math.round(v)))
}
