// Live achievements engine — derives achievement progress from real store
// state instead of the static mock seeds. Seeded (grandfathered) achievements
// keep their earned status; everything else unlocks dynamically and fires a
// toast via the store's `checkAchievements` action.

import type { SubjectId } from '../data/content/content-types'

export interface LiveStats {
  videosCompleted: number
  totalVideos: number
  streak: number
  testsTaken: number
  bestPct: number // 0..1 best score ever
  testsAbove100: number
  focusSessionsTotal: number
  notesCount: number
  hoursTotal: number
  subjectPct: Record<SubjectId, number>
  pbBeats: number // times a later attempt beat every earlier one (PB Breaker)
  doubtsAsked: number // cumulative doubts posted to the forum
  earlyBirdCount: number // distinct days with study activity before 6 AM
  nightOwlCount: number // distinct days with study activity after midnight
}

// Minimal slice of the store the engine needs (keeps this module free of
// circular imports with store.ts).
export interface StatsSource {
  videoProgress: Record<string, { fraction: number; completed: boolean }>
  history: { score: number; total: number }[]
  notes: unknown[]
  streak: number
  focusSessionsTotal: number
  hoursTotal: number
  subjectPct: Record<SubjectId, number>
  doubtsAsked: number
  earlyBirdCount: number
  nightOwlCount: number
}

export function collectStats(s: StatsSource): LiveStats {
  const ids = Object.keys(s.videoProgress)
  const videosCompleted = ids.filter((id) => s.videoProgress[id]?.completed).length
  const testsTaken = s.history.length
  const bestPct = testsTaken
    ? Math.max(...s.history.map((h) => (h.total ? h.score / h.total : 0)))
    : 0
  const testsAbove100 = s.history.filter((h) => h.score > 100).length
  // PB beats — walk attempts chronologically (store order is newest-first) and
  // count how many times one exceeded every attempt before it. Purely
  // self-referential: your only opponent is your earlier self.
  let pbBest = -1
  let pbBeats = 0
  ;[...s.history].reverse().forEach((h) => {
    const pct = h.total ? (h.score / h.total) * 100 : 0
    if (pct > pbBest) {
      pbBest = pct
      pbBeats++
    }
  })
  return {
    videosCompleted,
    totalVideos: ids.length,
    streak: s.streak,
    testsTaken,
    bestPct,
    testsAbove100,
    focusSessionsTotal: s.focusSessionsTotal,
    notesCount: s.notes.length,
    hoursTotal: s.hoursTotal,
    subjectPct: s.subjectPct,
    pbBeats,
    doubtsAsked: s.doubtsAsked,
    earlyBirdCount: s.earlyBirdCount,
    nightOwlCount: s.nightOwlCount,
  }
}

// Progress contributors per achievement id (ach-1..ach-16 seeded in
// mock-data, ach-17+ live-native). Return -1 when the achievement has no live
// signal — the caller then falls back to the seeded progress value.
export const LIVE_PROGRESS: Record<string, (st: LiveStats) => number> = {
  'ach-1': (st) => (st.videosCompleted >= 1 ? 1 : 0),
  'ach-2': (st) => st.streak / 7,
  'ach-3': (st) => st.streak / 30,
  'ach-4': (st) => st.streak / 100,
  'ach-5': (st) => st.testsAbove100 / 10,
  'ach-6': (st) => st.bestPct,
  'ach-7': (st) => st.testsTaken / 50,
  'ach-8': (st) => st.subjectPct.physics ?? Object.values(st.subjectPct)[0] ?? 0,
  'ach-9': (st) => st.subjectPct.chemistry ?? Object.values(st.subjectPct)[1] ?? Object.values(st.subjectPct)[0] ?? 0,
  'ach-10': (st) => st.subjectPct.maths ?? Object.values(st.subjectPct)[2] ?? Object.values(st.subjectPct)[0] ?? 0,
  'ach-11': (st) => {
    const vals = Object.values(st.subjectPct)
    if (vals.length === 0) return 0
    return Math.min(...vals) / 0.8
  },
  'ach-12': (st) => st.nightOwlCount / 10, // Night Owl — 10 after-midnight sessions
  'ach-13': (st) => st.earlyBirdCount / 10, // Early Bird — 10 pre-6 AM sessions
  'ach-14': (st) => st.pbBeats / 3, // PB Breaker — beat your own best 3 times
  'ach-15': (st) => st.bestPct / 0.9, // Sharp Shooter — 90%+ in any test
  'ach-16': (st) => st.doubtsAsked / 100, // Doubt Destroyer — ask 100 doubts
  // --- live-native achievements ---
  'ach-17': (st) => st.testsTaken / 50, // Half Century — attempt 50 tests
  'ach-18': (st) => st.focusSessionsTotal / 4, // Deep Focus — 4 focus sessions
  'ach-19': (st) => st.notesCount / 35, // Archive Keeper — keep 35 notes
  'ach-20': (st) => st.videosCompleted / 200, // Video Virtuoso — 200 lectures
  'ach-21': (st) => st.hoursTotal / 150, // Marathoner — 150 study hours
}

export function liveProgressFor(id: string, st: LiveStats): number {
  const fn = LIVE_PROGRESS[id]
  if (!fn) return -1
  return Math.max(0, Math.min(1, fn(st)))
}

export function fmtUnlockDate(iso: string | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
