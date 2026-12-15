// Self-stats engine — every comparison here is YOU vs YOUR OWN PAST.
// The leaderboard subsystem was removed (Task 15): nothing in this module
// looks at another learner. Inputs are the store's real history rows and the
// shared 15-week consistency heatmap, so every surface (Progress page,
// dashboard widgets, results screen) quotes the same honest numbers.

import type { HeatCell } from '../data/content/content-types'

export interface HistorySlice {
  name: string
  subject: string
  daysAgo: number
  score: number
  total: number
  timeTaken: number
}

// --- period windows ---------------------------------------------------------

export type Period = 'week' | 'month'

const WINDOW_DAYS: Record<Period, number> = { week: 7, month: 30 }

// Day-indexed minutes straight from the heatmap (last entry = today).
// The heatmap itself is passed in by the caller — content lives in the
// in-app DB and reaches this engine via the store (Task 27).
function dayMinutes(heatmap: HeatCell[]): { date: string; minutes: number }[] {
  return heatmap.map((c) => ({ date: c.date, minutes: c.minutes }))
}

export interface PeriodDelta {
  windowDays: number
  // study time
  minutes: number
  prevMinutes: number
  // active days (>0 study minutes)
  activeDays: number
  prevActiveDays: number
  // tests
  tests: number
  prevTests: number
  // average score (percent) across the window's tests, 0 when none
  avgPct: number
  prevAvgPct: number
  prevLabel: string
}

export function periodDelta(history: HistorySlice[], period: Period, heatmap: HeatCell[] = []): PeriodDelta {
  const days = WINDOW_DAYS[period]
  const mins = dayMinutes(heatmap)
  const n = mins.length
  const cur = mins.slice(n - days)
  const prev = mins.slice(Math.max(0, n - days * 2), n - days)
  const sum = (arr: { minutes: number }[]) => arr.reduce((a, c) => a + Math.max(0, c.minutes), 0)
  const active = (arr: { minutes: number }[]) => arr.filter((c) => c.minutes > 0).length

  const inWindow = (h: HistorySlice) => h.daysAgo < days
  const curTests = history.filter(inWindow)
  const prevTests = history.filter((h) => h.daysAgo >= days && h.daysAgo < days * 2)
  const pct = (rows: HistorySlice[]) =>
    rows.length ? rows.reduce((a, h) => a + (h.total ? (h.score / h.total) * 100 : 0), 0) / rows.length : 0

  return {
    windowDays: days,
    minutes: sum(cur),
    prevMinutes: sum(prev),
    activeDays: active(cur),
    prevActiveDays: active(prev),
    tests: curTests.length,
    prevTests: prevTests.length,
    avgPct: pct(curTests),
    prevAvgPct: pct(prevTests),
    prevLabel: period === 'week' ? 'last week' : 'last month',
  }
}

// Per-day minutes for the CURRENT window (oldest → today) — sparkline fuel.
export function windowSeries(period: Period, heatmap: HeatCell[] = []): number[] {
  const days = WINDOW_DAYS[period]
  return dayMinutes(heatmap).slice(-days).map((d) => d.minutes)
}

// --- weekly rhythm ----------------------------------------------------------

// Totals for the last n ISO weeks (Mon-start, oldest first) + the trailing
// average, straight off the consistency heatmap.
export function weeklyTotals(n = 8, heatmap: HeatCell[] = []): { label: string; hours: number; activeDays: number }[] {
  const mins = dayMinutes(heatmap)
  const weeks: { label: string; hours: number; activeDays: number }[] = []
  // group from the end so the final (partial) week stays the current one
  for (let end = mins.length; end > 0 && weeks.length < n; end -= 7) {
    const chunk = mins.slice(Math.max(0, end - 7), end)
    if (chunk.length < 7 && weeks.length > 0) break // ignore a torn leading sliver
    const total = chunk.reduce((a, c) => a + Math.max(0, c.minutes), 0)
    const first = chunk[0]?.date ? new Date(chunk[0].date + 'T00:00:00') : new Date()
    weeks.unshift({
      label: `${first.getMonth() + 1}/${Math.max(1, first.getDate())}`,
      hours: Math.round((total / 60) * 10) / 10,
      activeDays: chunk.filter((c) => c.minutes > 0).length,
    })
  }
  return weeks
}

// --- tests vs your past self ------------------------------------------------

export interface TestComparison {
  id?: string
  name: string
  subject: string
  daysAgo: number
  pct: number // 0..100
  score: number
  total: number
  // delta vs the average of up to 3 previous attempts (pp) — null for the
  // very first attempt (nothing of yours to compare against yet)
  delta: number | null
  prevAvg: number | null
  isPB: boolean // beats every earlier attempt
}

// History arrives newest-first (submitTest prepends, daysAgo grows with age).
// We walk it chronologically and score each attempt against the
// walker's own past — the purest "you vs you" signal there is.
export function testComparisons(history: HistorySlice[], limit = 14): TestComparison[] {
  const chrono = [...history].reverse()
  const seen: number[] = []
  let best = -1
  const rows: TestComparison[] = chrono.map((h) => {
    const pct = h.total ? (h.score / h.total) * 100 : 0
    const window = seen.slice(-3)
    const prevAvg = window.length
      ? window.reduce((a, v) => a + v, 0) / window.length
      : null
    const delta = prevAvg !== null ? pct - prevAvg : null
    const isPB = pct > best
    if (pct > best) best = pct
    seen.push(pct)
    return { name: h.name, subject: h.subject, daysAgo: h.daysAgo, pct, score: h.score, total: h.total, delta, prevAvg, isPB }
  })
  return rows.reverse().slice(0, limit) // newest first again
}

// How many times a later attempt exceeded all earlier ones (PB Breaker fuel).
export function pbBeats(history: HistorySlice[]): number {
  const chrono = [...history].reverse()
  let best = -1
  let beats = 0
  chrono.forEach((h) => {
    const pct = h.total ? (h.score / h.total) * 100 : 0
    if (pct > best) {
      best = pct
      beats++
    }
  })
  return beats
}

// --- subject momentum --------------------------------------------------------

export interface SubjectMomentum {
  subject: string
  recent: number | null // avg pct of last up-to-3 attempts
  before: number | null // avg pct of the 3 before those
  delta: number // pp; 0 when not comparable
  count: number
}

export function subjectMomentum(history: HistorySlice[], subjects: string[]): SubjectMomentum[] {
  return subjects.map((subject) => {
    const rows = history.filter((h) => h.subject === subject) // newest first
    const pctOf = (h: HistorySlice) => (h.total ? (h.score / h.total) * 100 : 0)
    const recentRows = rows.slice(0, 3)
    const beforeRows = rows.slice(3, 6)
    const avg = (arr: HistorySlice[]) => (arr.length ? arr.reduce((a, h) => a + pctOf(h), 0) / arr.length : null)
    const recent = avg(recentRows)
    const before = avg(beforeRows)
    return {
      subject,
      recent,
      before,
      delta: recent !== null && before !== null ? recent - before : 0,
      count: rows.length,
    }
  }).filter((m) => m.count > 0)
}

// --- personal bests -----------------------------------------------------------

export interface PersonalBests {
  bestTest: { name: string; pct: number; daysAgo: number } | null
  bestSubject: { subject: string; pct: number } | null // best single-attempt pct by subject
  bestDay: { date: string; hours: number } | null
  longestRun: number // consecutive active days (heatmap)
  activeDays105: number
  totalHours: number
}

export function personalBests(history: HistorySlice[], heatmap: HeatCell[] = []): PersonalBests {
  const pctOf = (h: HistorySlice) => (h.total ? (h.score / h.total) * 100 : 0)
  let bestTest: PersonalBests['bestTest'] = null
  const bySubject = new Map<string, number>()
  history.forEach((h) => {
    const pct = pctOf(h)
    if (!bestTest || pct > bestTest.pct) bestTest = { name: h.name, pct, daysAgo: h.daysAgo }
    const cur = bySubject.get(h.subject) ?? -1
    if (pct > cur) bySubject.set(h.subject, pct)
  })
  let bestSubject: PersonalBests['bestSubject'] = null
  bySubject.forEach((pct, subject) => {
    if (!bestSubject || pct > bestSubject.pct) bestSubject = { subject, pct }
  })

  const mins = dayMinutes(heatmap)
  let bestCell = mins[0]
  mins.forEach((c) => { if (c.minutes > (bestCell?.minutes ?? -1)) bestCell = c })
  let run = 0
  for (let i = mins.length - 1; i >= 0; i--) {
    if (mins[i]!.minutes > 0) run++
    else break
  }
  const total = mins.reduce((a, c) => a + Math.max(0, c.minutes), 0)

  return {
    bestTest,
    bestSubject,
    bestDay: bestCell ? { date: bestCell.date, hours: Math.round((bestCell.minutes / 60) * 10) / 10 } : null,
    longestRun: run,
    activeDays105: mins.filter((c) => c.minutes > 0).length,
    totalHours: Math.round((total / 60) * 10) / 10,
  }
}

// Friendly day label for "N days ago".
export function dayLabel(daysAgo: number): string {
  if (daysAgo <= 0) return 'Today'
  if (daysAgo === 1) return 'Yesterday'
  if (daysAgo < 7) return `${daysAgo}d ago`
  if (daysAgo < 30) return `${Math.floor(daysAgo / 7)}w ago`
  return `${Math.floor(daysAgo / 30)}mo ago`
}
