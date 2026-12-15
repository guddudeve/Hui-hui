


import { createStore } from 'zustand/vanilla'
import { persist } from 'zustand/middleware'
import { toast } from '@/lib/toast'
import { goto, resolve } from '@/lib/navigation'
// FRONTEND-ONLY (Task 27 → de-served): content is generated deterministically
// in the browser (src/lib/local-content.ts → mock-data generators) and hydrated
// into this store on boot. No server, no fetch — everything persists in
// localStorage via the zustand persist below.
import type {
  SubjectId,
  Subject,
  Chapter,
  Video,
  TestItem,
  DoubtItem,
  DoubtReplyItem,
  NoteItem,
  Achievement,
  LiveSession,
  ActivityItem,
  HeatCell,
} from '../data/content/content-types'
import { buildCurriculumCatalog, createCustomSubject } from '../data/content/curriculum'
import { PERSONAL_MILESTONES } from '../data/content/content-types'
import { collectStats, liveProgressFor } from '../domain/achievements'
import { DEFAULT_ACCENT, coerceAccent, type AccentId } from '../lib/theme/accents'
import { DEFAULT_UI_SCALE, coerceUiScale } from '../lib/theme/scale'

export type TabId =
  | 'home'
  | 'learning'
  | 'tests'
  | 'notes'
  | 'focus'
  | 'analytics'
  | 'profile'
  | 'syllabus'
  | 'doubts'
  | 'playground'

export interface UserProfile {
  name: string
  location: string
  bio: string
  targetYear: string
  batch: string
  examName: string
}

export interface WidgetState {
  id: string
  type: string
  x: number
  y: number
  w: number
  h: number
  z: number
  /** Optional span-token override (dashboard Customize mode) — the declarative
   *  manifest span applies when absent. Not a Tailwind class: a validated
   *  platform span token (see platform/widgets/spans.ts). */
  span?: string
}

export interface VideoProgress {
  fraction: number // 0..1
  completed: boolean
}

export interface HistoryRow {
  id: string
  name: string
  type: string
  subject: string
  daysAgo: number
  score: number
  total: number
  timeTaken: number
  trend: number
}

export type NotificationKind =
  | 'achievement'
  | 'milestone'
  | 'test'
  | 'focus'
  | 'lecture'
  | 'live'
  | 'doubt'
  | 'day'
  | 'system'

export interface DeltaNotification {
  id: string
  kind: NotificationKind
  title: string
  body: string
  at: number // epoch ms
  read: boolean
  tab?: TabId // destination when tapped
}

// Seed a believable inbox so the panel is useful on first load. Timestamps are
// relative to store creation; persisted state replaces these immediately.
function seedNotifications(): DeltaNotification[] {
  const now = Date.now()
  const m = 60_000
  return [
    { id: 'ntf-seed-1', kind: 'live', title: 'Live class soon', body: 'Chemical Equilibrium — Le Chatelier · starts in ~2h', at: now - 12 * m, read: false, tab: 'learning' },
    { id: 'ntf-seed-2', kind: 'milestone', title: 'Points milestone close — 3,000 ahead', body: 'You are 145 pts from 3,000. Every mock moves the needle.', at: now - 64 * m, read: false, tab: 'analytics' },
    { id: 'ntf-seed-3', kind: 'test', title: 'JEE Advanced Mock 02 closes in 3h', body: 'Physics · 300 marks · attempt before the deadline', at: now - 5 * 60 * m, read: true, tab: 'tests' },
    { id: 'ntf-seed-4', kind: 'day', title: 'Weekly consistency report ready', body: '6 of 7 active days · 31.4h studied this week', at: now - 26 * 60 * m, read: true, tab: 'analytics' },
    { id: 'ntf-seed-5', kind: 'doubt', title: 'Your doubt got 4 upvotes', body: '“Why is angular momentum conserved when no external torque acts?”', at: now - 49 * 60 * m, read: true, tab: 'doubts' },
  ]
}

// --- seed deterministic initial progress ---
// Parameterized (Task 27): runs ONCE after the content catalog arrives from
// the in-app database, and only when the device has no video progress yet.
// Each subject gets a distinct target completion so the dashboard reflects a
// believable learning journey (earlier chapters finished first, mastery
// declining across subjects) instead of an identical value everywhere.
const SUBJECT_TARGET: Record<SubjectId, number> = {
  physics: 0.71,
  chemistry: 0.55,
  maths: 0.48,
  biology: 0.4,
  cs: 0.33,
  english: 0.25,
}

// ============================================================================
// Heatmap-derived streak (Task 29) — the study heatmap (HeatCell[]: one
// { date, minutes } per day, oldest → newest, last cell = today) is the
// SINGLE SOURCE OF TRUTH for the streak. computeStreak counts consecutive
// active days ending today; a still-open today (0 minutes so far) never
// breaks the count. rollDay / addStudyHours / hydrateContent all funnel
// through these helpers — no independent streak counter exists anymore.
// ============================================================================
const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function computeStreak(hm: HeatCell[]): number {
  if (!hm.length) return 0
  let i = hm.length - 1
  if (hm[i]!.minutes <= 0) i-- // today is still open — it can't break the streak
  let n = 0
  while (i >= 0 && hm[i]!.minutes > 0) {
    n++
    i--
  }
  return n
}

// The heatmap is seeded demo content (Task 27/29): the DB pins its last cell
// to the day the seed was generated. As the real clock outruns the seed,
// appending zero-cells alone would break the demo streak the very next day
// (rollDay even fired a spurious "streak reset" notification). So the grid is
// RE-ANCHORED first: every cell shifts forward by the same offset so the
// series always ends on the real today — preserving the one-cell-per-day
// shape, the 15-week window and the seeded streak on any boot date, online
// or off. A locally-bumped today-cell shifts with the grid and keeps
// counting (the whole series is demo fabric; the narrative "N-day streak,
// today still open" is what must survive). Only after re-anchoring do we
// append zero-cells for any remaining gap (defensive; normally zero).
function ensureThroughToday(hm: HeatCell[]): HeatCell[] {
  if (!hm.length) return hm
  const today = dateKey(new Date())
  const last = hm[hm.length - 1]!.date
  if (last < today) {
    const shift = Math.round(
      (new Date(today + 'T00:00:00').getTime() - new Date(last + 'T00:00:00').getTime()) / 86400000
    )
    if (shift > 0) {
      const grid = hm.map((c) => {
        const d = new Date(c.date + 'T00:00:00')
        d.setDate(d.getDate() + shift)
        return { date: dateKey(d), minutes: c.minutes }
      })
      hm = grid
    }
  }
  if (hm[hm.length - 1]!.date === today) return hm
  const out = [...hm]
  const cursor = new Date(out[out.length - 1]!.date + 'T00:00:00')
  for (let k = 0; k < 400; k++) {
    cursor.setDate(cursor.getDate() + 1)
    const key = dateKey(cursor)
    if (key > today) break
    out.push({ date: key, minutes: 0 })
  }
  return out
}

// Add study minutes to TODAY's cell and return the new heatmap + streak.
function bumpToday(hm: HeatCell[], minutes: number): { hm: HeatCell[]; streak: number } {
  const base = ensureThroughToday(hm)
  const key = dateKey(new Date())
  const idx = base.findIndex((c) => c.date === key)
  const next =
    idx === -1
      ? [...base, { date: key, minutes: Math.max(0, minutes) }]
      : base.map((c, i) => (i === idx ? { ...c, minutes: Math.max(0, c.minutes + minutes) } : c))
  return { hm: next, streak: computeStreak(next) }
}

function seedProgressFrom(videos: Video[], chapters: Chapter[], subjects: Subject[]): Record<string, VideoProgress> {
  const map: Record<string, VideoProgress> = {}
  subjects.forEach((sub) => {
    const subVideos = videos
      .filter((v) => v.subjectId === sub.id)
      // earlier chapters (then earlier videos) are completed first
      .sort((a, b) => {
        const ca = chapters.find((c) => c.id === a.chapterId)!.number
        const cb = chapters.find((c) => c.id === b.chapterId)!.number
        return ca - cb || a.number - b.number
      })
    const target = SUBJECT_TARGET[sub.id] ?? 0.4
    const completeCount = Math.round(subVideos.length * target)
    // a small "in progress" frontier just past the completed boundary
    const partialCount = Math.min(3, subVideos.length - completeCount)
    subVideos.forEach((v, i) => {
      if (i < completeCount) {
        map[v.id] = { fraction: 1, completed: true }
      } else if (i < completeCount + partialCount) {
        map[v.id] = { fraction: 0.35, completed: false }
      } else {
        map[v.id] = { fraction: 0, completed: false }
      }
    })
  })
  return map
}

const DEFAULT_WIDGETS: WidgetState[] = [
  // Task 36 — improvised layout. Same executive language, rebuilt on a strict
  // 20px vertical rhythm with a true right spine: identity row (greeting 880 /
  // live 500 — the live card earns real width), KPI band, performance band
  // (chart 920 / gauge 460), insight band whose right rail stacks active-days
  // (140h — fixes the 110h clip) over the exam ledger (190h), plan row
  // (next-class 500 + 210/210 twins + rings 420), a perfectly equal 4×335
  // library row, and a consistency finale (focus 620 / heatmap 760 — the ring
  // finally fits its 210h). Momentum and the custom countdown remain
  // Playground-only; their data lives in the KPI band / exam ledger.
  { id: 'w-greeting', type: 'greeting', x: 24, y: 24, w: 880, h: 104, z: 1 },
  { id: 'w-live', type: 'liveStatus', x: 924, y: 24, w: 500, h: 104, z: 1 },
  { id: 'w-kpis', type: 'kpiRow', x: 24, y: 148, w: 1400, h: 112, z: 1 },
  { id: 'w-hero', type: 'heroChart', x: 24, y: 280, w: 920, h: 340, z: 1 },
  { id: 'w-gauge', type: 'radialGauge', x: 964, y: 280, w: 460, h: 340, z: 1 },
  { id: 'w-insight', type: 'aiInsight', x: 24, y: 640, w: 470, h: 350, z: 1 },
  { id: 'w-usage', type: 'usageBars', x: 514, y: 640, w: 430, h: 350, z: 1 },
  { id: 'w-active', type: 'activeDays', x: 964, y: 640, w: 460, h: 140, z: 1 },
  { id: 'w-exam', type: 'examDetails', x: 964, y: 800, w: 460, h: 190, z: 1 },
  { id: 'w-nextclass', type: 'nextClass', x: 24, y: 1010, w: 500, h: 230, z: 1 },
  { id: 'w-streak', type: 'streak', x: 544, y: 1010, w: 210, h: 230, z: 1 },
  { id: 'w-goal', type: 'dailyGoal', x: 774, y: 1010, w: 210, h: 230, z: 1 },
  { id: 'w-rings', type: 'subjectRings', x: 1004, y: 1010, w: 420, h: 230, z: 1 },
  { id: 'w-tests', type: 'testDue', x: 24, y: 1260, w: 335, h: 240, z: 1 },
  { id: 'w-notes', type: 'quickNotes', x: 379, y: 1260, w: 335, h: 240, z: 1 },
  { id: 'w-activity', type: 'recentActivity', x: 734, y: 1260, w: 335, h: 240, z: 1 },
  { id: 'w-personal-best', type: 'personalBest', x: 1089, y: 1260, w: 335, h: 240, z: 1 },
  { id: 'w-focus', type: 'focusTimer', x: 24, y: 1520, w: 620, h: 240, z: 1 },
  { id: 'w-heatmap', type: 'heatmap', x: 664, y: 1520, w: 760, h: 240, z: 1 },
]

// Shape of the content payload the app hydrates on boot (localContentPayload).
export interface ContentPayload {
  subjects: Subject[]
  chapters: Chapter[]
  videos: Video[]
  tests: TestItem[]
  liveSessions: LiveSession[]
  achievements: Achievement[]
  activity: ActivityItem[]
  history: HistoryRow[]
  notes: NoteItem[]
  doubts: DoubtItem[]
  studyHours: { day: string; hours: number }[]
  scoreTrend: { test: string; score: number }[]
  subjectCompletion: { subject: string; value: number }[]
  studyHeatmap: HeatCell[]
}

export interface DeltaState {
  activeTab: TabId
  setTab: (t: TabId) => void
  /** ui-reset — mirror the URL into activeTab WITHOUT navigating (back/forward). */
  syncActiveTab: (t: TabId) => void
  cycleTab: (dir: -1 | 1) => void

  // --- Content catalog (Task 27) -------------------------------------------
  // Hydrated on boot from localContentPayload(); the arrays below are cached in
  // localStorage (persist) so boots render instantly. Empty until first hydrate.
  // User rows (notes / doubts / history) are LOCAL-TRUTH: they seed from the
  // payload once, then the persisted arrays win forever after.
  subjects: Subject[]
  chapters: Chapter[]
  videos: Video[]
  tests: TestItem[]
  liveSessions: LiveSession[]
  achievements: Achievement[]
  activity: ActivityItem[]
  studyHours: { day: string; hours: number }[]
  scoreTrend: { test: string; score: number }[]
  subjectCompletion: { subject: string; value: number }[]
  studyHeatmap: HeatCell[]
  contentHydrated: boolean
  /** True once user rows (notes/doubts/history) have been seeded from the
   *  generated payload — afterwards the persisted local arrays are the truth. */
  localRowsSeeded: boolean
  hydrateContent: (p: ContentPayload) => void

  // The Library absorbed the Live subsystem (Task 19): one page with two
  // views. Deep jumps (Join buttons, live notifications) land on the
  // live view; the in-page toggle writes back here. UI-only: not persisted.
  libraryView: 'lectures' | 'notes' | 'doubts'
  setLibraryView: (v: 'lectures' | 'notes' | 'doubts') => void


  // Profile & Settings live on ONE page (profile left / settings right).
  // Bumping this nonce asks that page to reveal + flash the settings pane —
  // used by the notification panel's “Preferences”.
  // UI-only signal: never persisted, 0 means “no jump requested”.
  settingsNonce: number
  jumpToSettings: () => void

  onboardingDone: boolean
  onboardingStep: number
  openOnboarding: (step?: number) => void
  finishOnboarding: () => void
  customCurriculum: boolean
  selectedSubjects: Subject[]
  applyCurriculum: (examName: string, subjects: Subject[]) => void
  addCustomSubjectToCatalog: (name: string, topics?: string[]) => Subject | null
  removeSubjectFromCatalog: (subjectId: SubjectId) => void
  addChapterToSubject: (subjectId: SubjectId, title: string) => void

  // user profile
  profile: UserProfile
  setProfile: (patch: Partial<UserProfile>) => void

  // progress
  videoProgress: Record<string, VideoProgress>
  setVideoProgress: (id: string, fraction: number) => void
  markVideoComplete: (id: string) => void
  subjectProgress: () => Record<SubjectId, number>
  totalHours: () => number

  // streak / goals
  streak: number
  dailyGoalHours: number
  hoursToday: number
  setDailyGoal: (h: number) => void
  addStudyHours: (h: number) => void
  customCountdownDate: string
  countdownLabel: string
  setCountdown: (label: string, date: string) => void

  // notes
  notes: NoteItem[]
  addNote: (n: Omit<NoteItem, 'id' | 'updatedAt'>) => void
  updateNote: (id: string, n: Partial<NoteItem>) => void
  // Pin toggle — unlike updateNote it never touches updatedAt, so the Recent
  // ordering stays stable when a note is pinned/unpinned (Task 44).
  setNotePinned: (id: string, pinned: boolean) => void
  deleteNote: (id: string) => void
  quickScratch: string
  setQuickScratch: (s: string) => void

  // doubts forum (persisted — posts, votes, threads and resolves survive reloads)
  doubts: DoubtItem[]
  votedDoubts: Record<string, boolean>
  doubtsAsked: number // cumulative asks (66 grandfathered from past activity)
  addDoubt: (text: string, subject: string) => void
  voteDoubt: (id: string) => void
  toggleDoubtResolved: (id: string) => void
  replyDoubt: (id: string, text: string) => void
  acceptReply: (doubtId: string, replyId: string) => void

  // personal XP total — milestones from PERSONAL_MILESTONES celebrate growth
  // (You vs. You; the old cross-learner leaderboard is gone)
  points: number
  pointsToday: number
  claimedQuestsByDate: Record<string, string[]>
  claimQuestReward: (questId: string, title: string, rewardXp: number) => void
  soundEnabled: boolean
  setSoundEnabled: (v: boolean) => void
  dashboardView: 'quest' | 'focus' | 'analytics' | 'bento' | 'trophies'
  setDashboardView: (v: 'quest' | 'focus' | 'analytics' | 'bento' | 'trophies') => void

  // tests
  history: HistoryRow[]
  submitTest: (row: Omit<HistoryRow, 'id' | 'daysAgo'>) => void

  // widgets
  widgets: WidgetState[]
  gridMode: boolean
  setGridMode: (v: boolean) => void
  updateWidget: (id: string, patch: Partial<WidgetState>) => void
  /** Reorder a widget within the board (dashboard Customize mode): dir −1
   *  moves it one slot earlier (renders left/up), +1 one slot later. */
  moveWidget: (id: string, dir: -1 | 1) => void
  bringToFront: (id: string) => void
  removeWidget: (id: string) => void
  addWidget: (type: string) => void
  resetWidgets: () => void

  // video modal / pip
  theaterVideoId: string | null
  pipVideoId: string | null
  openTheater: (id: string) => void
  closeTheater: () => void
  enterPip: () => void
  closePip: () => void
  restoreFromPip: () => void

  // live
  liveAttended: boolean
  setLiveAttended: (v: boolean) => void

  // focus timer (pomodoro)
  focusLenMin: number
  focusLeft: number // seconds remaining
  focusRunning: boolean
  focusSessionsToday: number
  focusSessionsTotal: number
  startFocus: () => void
  pauseFocus: () => void
  resetFocus: () => void
  setFocusLen: (min: number) => void
  tickFocus: () => void

  // keyboard shortcuts overlay
  shortcutsOpen: boolean
  setShortcuts: (v: boolean) => void

  // test-attempt guard: true while a paper is on screen — layout keyboard
  // shortcuts (numbers/arrows/P/N) must not navigate away and destroy the
  // attempt. Session-scope only: deliberately NOT in partialize.
  attemptActive: boolean
  setAttemptActive: (v: boolean) => void

  // time-of-day study signals (feed Night Owl / Early Bird achievements)
  nightOwlCount: number
  earlyBirdCount: number
  lastOwlDay: string | null
  lastBirdDay: string | null
  recordActivity: () => void

  // live achievements
  unlockedExtra: Record<string, string> // achievement id → ISO unlock date (live unlocks)
  checkAchievements: () => void

  // notification center (real events: unlocks, personal bests, tests, focus, …)
  notifications: DeltaNotification[]
  notifOpen: boolean
  setNotifOpen: (v: boolean) => void
  pushNotification: (n: Omit<DeltaNotification, 'id' | 'at' | 'read'>) => void
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  clearNotifications: () => void

  // per-kind notification preferences — muted kinds never enter the inbox
  notifPrefs: Record<NotificationKind, boolean>
  setNotifPref: (kind: NotificationKind, enabled: boolean) => void
  setAllNotifPrefs: (enabled: boolean) => void

  // per-kind grouping override — kinds marked true always render expanded in
  // the inbox instead of collapsing consecutive same-kind runs (spam guard)
  notifNoCollapse: Record<NotificationKind, boolean>
  setNotifNoCollapse: (kind: NotificationKind, v: boolean) => void

  // daily auto cloud backup — writes the reserved “auto” slot once per calendar
  // day while the app is open (the actual PUT lives in lib/cloud-snapshot.ts)
  autoCloudSave: boolean
  setAutoCloudSave: (v: boolean) => void
  lastAutoSaveAt: string | null // ISO timestamp of the last successful auto save

  // data backup — restores a whitelisted subset of data keys from an exported JSON
  applyBackup: (data: Record<string, unknown>) => void

  // appearance — real reduce-motion toggle (app-shell applies a global class)
  reduceMotion: boolean
  setReduceMotion: (v: boolean) => void

  // appearance — accent tint id (Settings → Appearance swatches). The id is
  // projected onto <html data-tint> by +layout.svelte; the catalog lives in
  // src/lib/theme/accents.ts. Core default "mono" renders exactly as before.
  accent: AccentId
  setAccent: (a: AccentId) => void

  // appearance — interface density. Compact scales the document root font-size
  // down (see styles/app.css) so every rem-based spacing/type utility tightens.
  density: 'comfortable' | 'compact'
  setDensity: (d: 'comfortable' | 'compact') => void

  // appearance — interface scale as a zoom percentage (1–100). 100 = original
  // size; the layout projects it onto the --ui-scale CSS variable.
  uiScale: number
  setUiScale: (s: number) => void
  resetAppearance: () => void

  // streak widget — which weekdays count as study days in the M–S strip
  streakWeek: boolean[]
  setStreakWeek: (days: boolean[]) => void

  // day rollover — resets per-day counters and keeps the streak honest at midnight
  lastActiveDay: string | null
  rollDay: () => void

  // next-class widget cycling (index into the live + upcoming session list)
  nextClassIdx: number
  cycleNextClass: (dir: 1 | -1) => void
}

export const appStore = createStore<DeltaState>()(
  persist(
    (set, get) => ({
      activeTab: 'home',
      // ui-reset — activeTab is a MIRROR of the real URL. Navigation goes
      // through goto(); syncActiveTab() is the reverse direction
      // (browser back/forward, manual URL edits) and never navigates.
      setTab: (t) => {
        if (t === 'analytics' || t === 'focus') {
          set({ dashboardView: t })
          if (get().activeTab !== 'home') {
            set({ activeTab: 'home' })
            goto(resolve('/'))
          }
          return
        }
        if (get().activeTab === t) return
        set({ activeTab: t })
        goto(resolve(t === 'home' ? '/' : `/${t}`))
      },
      syncActiveTab: (t) => set({ activeTab: t }),
      cycleTab: (dir) => {
        const order: TabId[] = [
          'home', 'learning', 'tests', 'syllabus',
        ]
        const i = order.indexOf(get().activeTab)
        if (i === -1) {
          get().setTab(dir === 1 ? order[0]! : order[order.length - 1]!)
          return
        }
        const next = order[(i + dir + order.length) % order.length]!
        get().setTab(next)
      },

      settingsNonce: 0,
      jumpToSettings: () => set((s) => ({ settingsNonce: s.settingsNonce + 1 })),

      onboardingDone: false,
      onboardingStep: 0,
      openOnboarding: (step = 0) => set({ onboardingDone: false, onboardingStep: step }),
      finishOnboarding: () => set({ onboardingDone: true, onboardingStep: 0 }),
      customCurriculum: false,
      selectedSubjects: [],
      applyCurriculum: (examName, pickedSubjects) => {
        const s = get()
        const catalog = buildCurriculumCatalog(examName, pickedSubjects)
        const nextProgress = { ...s.videoProgress }
        const freshSubjects = catalog.subjects.filter(
          (sub) => !catalog.videos.some((v) => v.subjectId === sub.id && v.id in nextProgress),
        )
        if (freshSubjects.length > 0 && Object.keys(nextProgress).length === 0) {
          Object.assign(nextProgress, seedProgressFrom(catalog.videos, catalog.chapters, catalog.subjects))
        }
        set({
          customCurriculum: true,
          selectedSubjects: catalog.subjects,
          subjects: catalog.subjects,
          chapters: catalog.chapters,
          videos: catalog.videos,
          tests: catalog.tests,
          liveSessions: catalog.liveSessions,
          videoProgress: nextProgress,
        })
      },
      addCustomSubjectToCatalog: (name, topics) => {
        const clean = name.trim()
        if (!clean) return null
        const s = get()
        const entry = createCustomSubject(clean, s.subjects.length, topics)
        const existingIdx = s.subjects.findIndex((x) => x.id === entry.id)
        const nextSubjects =
          existingIdx >= 0
            ? s.subjects.map((x, idx) => (idx === existingIdx ? entry : x))
            : [...s.subjects, entry]
        get().applyCurriculum(s.profile.examName, nextSubjects)
        return entry
      },
      removeSubjectFromCatalog: (subjectId) => {
        const s = get()
        if (s.subjects.length <= 1) return
        const nextSubjects = s.subjects.filter((x) => x.id !== subjectId)
        get().applyCurriculum(s.profile.examName, nextSubjects)
      },
      addChapterToSubject: (subjectId, title) => {
        const clean = title.trim()
        if (!clean) return
        const s = get()
        const existingTitles = s.chapters
          .filter((c) => c.subjectId === subjectId)
          .map((c) => c.title)
        if (existingTitles.some((t) => t.toLowerCase() === clean.toLowerCase())) return
        const nextSubjects = s.subjects.map((sub) =>
          sub.id === subjectId
            ? { ...sub, topics: [...existingTitles, clean] }
            : sub,
        )
        get().applyCurriculum(s.profile.examName, nextSubjects)
      },

      // --- content catalog: empty until the first hydrate lands ---
      subjects: [],
      chapters: [],
      videos: [],
      tests: [],
      liveSessions: [],
      achievements: [],
      activity: [],
      studyHours: [],
      scoreTrend: [],
      subjectCompletion: [],
      studyHeatmap: [],
      contentHydrated: false,
      localRowsSeeded: false,
      hydrateContent: (p) => {
        const s = get()
        const useSeedRows =
          !s.localRowsSeeded && s.notes.length === 0 && s.doubts.length === 0 && s.history.length === 0

        const todayK = dateKey(new Date())
        const anchored = ensureThroughToday(p.studyHeatmap)
        const localTodayMin = s.studyHeatmap.find((c) => c.date === todayK)?.minutes ?? 0
        const hm = ensureThroughToday(
          anchored.map((c) =>
            c.date === todayK ? { ...c, minutes: Math.max(c.minutes, localTodayMin) } : c
          )
        )

        const custom =
          s.customCurriculum && s.selectedSubjects.length > 0
            ? buildCurriculumCatalog(s.profile.examName, s.selectedSubjects)
            : null

        set({
          subjects: custom ? custom.subjects : p.subjects,
          chapters: custom ? custom.chapters : p.chapters,
          videos: custom ? custom.videos : p.videos,
          tests: custom ? custom.tests : p.tests,
          liveSessions: custom ? custom.liveSessions : p.liveSessions,
          achievements: p.achievements,
          activity: p.activity,
          studyHours: p.studyHours,
          scoreTrend: p.scoreTrend,
          subjectCompletion: p.subjectCompletion,
          studyHeatmap: hm,
          streak: computeStreak(hm),
          notes: useSeedRows ? p.notes : s.notes,
          doubts: useSeedRows ? p.doubts : s.doubts,
          history: useSeedRows ? p.history : s.history,
          localRowsSeeded: true,
          contentHydrated: true,
        })

        // First boot on this device: derive the demo learning journey from
        // the freshly-hydrated catalog (was previously a hardcoded import).
        if (Object.keys(get().videoProgress).length === 0) {
          const activeCatalog = custom ?? p
          set({ videoProgress: seedProgressFrom(activeCatalog.videos, activeCatalog.chapters, activeCatalog.subjects) })
        }
      },

      profile: {
        name: '',
        location: '',
        bio: '',
        targetYear: '',
        batch: '',
        examName: '',
      },
      setProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),

      videoProgress: {}, // seeded after content hydrate (first boot only)
      setVideoProgress: (id, fraction) => {
        const wasCompleted = get().videoProgress[id]?.completed ?? false
        set((s) => ({
          videoProgress: {
            ...s.videoProgress,
            [id]: {
              fraction,
              completed: fraction >= 0.98 || (s.videoProgress[id]?.completed ?? false),
            },
          },
        }))
        // First time this video crosses the completion threshold
        if (!wasCompleted && fraction >= 0.98) get().checkAchievements()
      },
      markVideoComplete: (id) => {
        const wasCompleted = get().videoProgress[id]?.completed ?? false
        const v = get().videos.find((x) => x.id === id)
        let xpGain = 0
        set((s) => {
          const { hm, streak } = bumpToday(s.studyHeatmap, 30)
          const mult = streak >= 14 ? 1.5 : streak >= 7 ? 1.25 : streak >= 3 ? 1.1 : 1
          xpGain = wasCompleted ? 0 : Math.round(15 * mult)
          return {
            videoProgress: { ...s.videoProgress, [id]: { fraction: 1, completed: true } },
            studyHeatmap: hm,
            streak,
            hoursToday: Math.min(s.dailyGoalHours + 2, s.hoursToday + 0.5),
            points: s.points + xpGain,
            pointsToday: s.pointsToday + xpGain,
            activity:
              xpGain > 0 && v
                ? [
                    {
                      id: `act-${Date.now()}`,
                      type: 'video',
                      label: `Completed ${v.title} (+${xpGain} XP)`,
                      minutesAgo: 0,
                    },
                    ...s.activity,
                  ].slice(0, 20)
                : s.activity,
          }
        })
        if (v) {
          get().pushNotification({
            kind: 'lecture',
            title: 'Lecture completed',
            body: xpGain > 0 ? `${v.title} · +${xpGain} XP · +30m study` : `${v.title} · +30m study time`,
            tab: 'learning',
          })
        }
        get().checkAchievements()
      },
      subjectProgress: () => {
        const vp = get().videoProgress
        const out = {} as Record<SubjectId, number>
        get().subjects.forEach((sub) => {
          const subVideos = get().videos.filter((v) => v.subjectId === sub.id)
          const done = subVideos.filter((v) => vp[v.id]?.completed).length
          out[sub.id] = subVideos.length ? done / subVideos.length : 0
        })
        return out
      },
      totalHours: () => {
        const vp = get().videoProgress
        return Math.round(
          get().videos.reduce((acc, v) => acc + (vp[v.id]?.fraction ?? 0) * (v.durationSec / 3600), 0)
        )
      },

      streak: 23,
      dailyGoalHours: 6,
      hoursToday: 3.5,
      customCountdownDate: '2027-01-24',
      countdownLabel: 'Exam Day',
      setDailyGoal: (h) => set({ dailyGoalHours: h }),
      // Study time lands in TODAY's heatmap cell — the streak re-derives
      // instantly (Task 29): finish a lecture and watch 23 → 24.
      addStudyHours: (h) =>
        set((s) => {
          const { hm, streak } = bumpToday(s.studyHeatmap, Math.round(h * 60))
          return { studyHeatmap: hm, streak, hoursToday: Math.min(s.dailyGoalHours + 2, s.hoursToday + h) }
        }),
      setCountdown: (label, date) => set({ countdownLabel: label, customCountdownDate: date }),

      notes: [], // seeded from the generated payload once; persisted local-truth after
      addNote: (n) => {
        const note: NoteItem = { ...n, id: `note-${Date.now()}`, updatedAt: Date.now() }
        set((s) => ({ notes: [note, ...s.notes] }))
        get().checkAchievements()
      },
      updateNote: (id, n) => {
        set((s) => ({
          notes: s.notes.map((x) => (x.id === id ? { ...x, ...n, updatedAt: Date.now() } : x)),
        }))
      },
      setNotePinned: (id, pinned) => {
        set((s) => ({
          notes: s.notes.map((x) => (x.id === id ? { ...x, pinned } : x)),
        }))
      },
      deleteNote: (id) => {
        set((s) => ({ notes: s.notes.filter((x) => x.id !== id) }))
      },
      quickScratch: '',
      setQuickScratch: (str) => set({ quickScratch: str }),

      // --- doubts forum ---
      doubts: [], // seeded from the generated payload once; persisted local-truth after
      votedDoubts: {},
      doubtsAsked: 66, // grandfathered count matching the seeded 0.66 progress
      addDoubt: (text, subject) => {
        const id = `doubt-${Date.now()}`
        const doubt: DoubtItem = {
          id,
          text: text.trim(),
          subject,
          asker: get().profile.name.trim() || 'You',
          answers: 0,
          upvotes: 0,
          hoursAgo: 0,
          resolved: false,
          mine: true,
          replies: [],
        }
        set((s) => ({ doubts: [doubt, ...s.doubts], doubtsAsked: s.doubtsAsked + 1 }))
        get().checkAchievements()
      },
      voteDoubt: (id) => {
        const has = !!get().votedDoubts[id]
        set((s) => ({
          votedDoubts: { ...s.votedDoubts, [id]: !has },
          doubts: s.doubts.map((d) =>
            d.id === id ? { ...d, upvotes: d.upvotes + (has ? -1 : 1) } : d
          ),
        }))
      },
      toggleDoubtResolved: (id) => {
        set((s) => ({
          doubts: s.doubts.map((d) => (d.id === id ? { ...d, resolved: !d.resolved } : d)),
        }))
      },
      // Task 48 — threaded answers. Optimistic append; the persist middleware
      // makes the whole thread durable across reloads (no server round-trip).
      replyDoubt: (id, text) => {
        const clean = text.trim()
        if (!clean) return
        const reply: DoubtReplyItem = {
          id: `reply-${Date.now()}`,
          text: clean,
          author: get().profile.name.trim() || 'You',
          mine: true,
          at: Date.now(),
        }
        set((s) => ({
          doubts: s.doubts.map((d) =>
            d.id === id
              ? { ...d, answers: Math.max(d.answers, (d.replies?.length ?? 0) + 1), replies: [...(d.replies ?? []), reply] }
              : d
          ),
        }))
      },
      // Endorsing an answer resolves the doubt.
      acceptReply: (doubtId, replyId) => {
        set((s) => ({
          doubts: s.doubts.map((d) =>
            d.id === doubtId ? { ...d, acceptedReplyId: replyId, resolved: true } : d
          ),
        }))
      },

      // --- personal XP points ---
      points: 2855,
      pointsToday: 0,
      claimedQuestsByDate: {},
      claimQuestReward: (questId, title, rewardXp) => {
        const key = dateKey(new Date())
        const s = get()
        const todayClaimed = s.claimedQuestsByDate[key] ?? []
        if (todayClaimed.includes(questId)) return
        const gain = Math.max(1, Math.round(rewardXp))
        set((curr) => ({
          points: curr.points + gain,
          pointsToday: curr.pointsToday + gain,
          claimedQuestsByDate: {
            ...curr.claimedQuestsByDate,
            [key]: [...(curr.claimedQuestsByDate[key] ?? []), questId],
          },
          activity: [
            { id: `act-${Date.now()}`, type: 'quest', label: `Claimed ${title} (+${gain} XP)`, minutesAgo: 0 },
            ...curr.activity,
          ].slice(0, 20),
        }))
        toast(`+${gain} XP claimed — ${title}`, {
          description: `Total XP: ${get().points.toLocaleString()}`,
        })
        get().pushNotification({
          kind: 'milestone',
          title: `Quest completed — ${title}`,
          body: `+${gain} XP added to your progression.`,
          tab: 'home',
        })
        get().checkAchievements()
      },
      soundEnabled: true,
      setSoundEnabled: (v) => set({ soundEnabled: v }),
      dashboardView: 'quest',
      setDashboardView: (v) => set({ dashboardView: v }),

      history: [], // seeded from the generated payload once; persisted local-truth after
      submitTest: (row) => {
        // Points economy: a perfect paper earns +20, scaled by score fraction.
        const prevPoints = get().points
        const prevRows = get().history // BEFORE this attempt lands
        const id = `hist-${Date.now()}`
        const gained = Math.max(1, Math.round((row.score / Math.max(1, row.total)) * 20))
        set((s) => ({
          history: [{ ...row, id, daysAgo: 0 }, ...s.history],
          points: s.points + gained,
          pointsToday: s.pointsToday + gained,
        }))

        const newPoints = get().points
        const pct = row.total ? (row.score / row.total) * 100 : 0
        toast(`+${gained} pts — total ${newPoints.toLocaleString()}`, {
          description: `${row.name} · ${Math.round(pct)}%`,
        })
        get().pushNotification({
          kind: 'test',
          title: `${row.name} — ${row.score}/${row.total}`,
          body: `+${gained} pts earned · total ${newPoints.toLocaleString()}`,
          tab: 'tests',
        })

        // --- You vs. You moments (replaces the old rank-up fanfare) ---
        // 1) Personal best: this attempt beats EVERY earlier one.
        if (prevRows.length > 0) {
          const prevBest = Math.max(...prevRows.map((h) => (h.total ? h.score / h.total : 0)))
          if (pct > prevBest * 100) {
            const by = pct - prevBest * 100
            toast(`New personal best — ${Math.round(pct)}%`, {
              description: `${by.toFixed(1)}% above your previous best. You vs. you: you won.`,
            })
            get().pushNotification({
              kind: 'milestone',
              title: `New personal best — ${Math.round(pct)}%`,
              body: `${row.name} · ${by.toFixed(1)}% above your previous best`,
              tab: 'analytics',
            })
          }
        }
        // 2) Points milestone: crossing a rung on the personal ladder gets its
        // own moment (toast + notification), whichever rung it is.
        const crossed = PERSONAL_MILESTONES.filter((m) => newPoints >= m && prevPoints < m)
        crossed.forEach((m) => {
          toast(`Milestone — ${m.toLocaleString()} points`, {
            description: 'Your Growth Journey just clicked over a rung.',
          })
          get().pushNotification({
            kind: 'milestone',
            title: `Milestone reached — ${m.toLocaleString()} pts`,
            body: 'Personal ladder: next rung unlocked on your Growth Journey.',
            tab: 'analytics',
          })
        })
        get().checkAchievements()
      },

      widgets: DEFAULT_WIDGETS,
      gridMode: false,
      setGridMode: (v) => set({ gridMode: v }),
      updateWidget: (id, patch) =>
        set((s) => ({ widgets: s.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)) })),
      moveWidget: (id, dir) =>
        set((s) => {
          const i = s.widgets.findIndex((w) => w.id === id)
          const j = i + dir
          if (i === -1 || j < 0 || j >= s.widgets.length) return s
          const next = [...s.widgets]
          const [moved] = next.splice(i, 1)
          next.splice(j, 0, moved!)
          return { widgets: next }
        }),
      bringToFront: (id) =>
        set((s) => {
          const maxZ = Math.max(...s.widgets.map((w) => w.z))
          return { widgets: s.widgets.map((w) => (w.id === id ? { ...w, z: maxZ + 1 } : w)) }
        }),
      removeWidget: (id) => set((s) => ({ widgets: s.widgets.filter((w) => w.id !== id) })),
      addWidget: (type) =>
        set((s) => {
          const maxZ = s.widgets.length ? Math.max(...s.widgets.map((w) => w.z)) : 1
          return {
            widgets: [
              ...s.widgets,
              { id: `w-${type}-${Date.now()}`, type, x: 80, y: 200, w: 260, h: 220, z: maxZ + 1 },
            ],
          }
        }),
      resetWidgets: () => set({ widgets: DEFAULT_WIDGETS, gridMode: false }),

      theaterVideoId: null,
      pipVideoId: null,
      openTheater: (id) => set({ theaterVideoId: id, pipVideoId: null }),
      closeTheater: () => set({ theaterVideoId: null }),
      enterPip: () => set((s) => ({ pipVideoId: s.theaterVideoId, theaterVideoId: null })),
      closePip: () => set({ pipVideoId: null }),
      restoreFromPip: () => set((s) => ({ theaterVideoId: s.pipVideoId, pipVideoId: null })),

      liveAttended: false,
      setLiveAttended: (v) => set({ liveAttended: v }),

      focusLenMin: 25,
      focusLeft: 25 * 60,
      focusRunning: false,
      focusSessionsToday: 0,
      focusSessionsTotal: 0,
      startFocus: () => set({ focusRunning: true }),
      pauseFocus: () => set({ focusRunning: false }),
      resetFocus: () => set((s) => ({ focusRunning: false, focusLeft: s.focusLenMin * 60 })),
      setFocusLen: (min) =>
        set((s) => ({ focusLenMin: min, focusLeft: s.focusRunning ? s.focusLeft : min * 60 })),
      tickFocus: () =>
        set((s) => {
          if (!s.focusRunning) return s
          const next = s.focusLeft - 1
          if (next > 0) return { focusLeft: next }
          // session complete — credit the study time and count the session
          toast('Focus session complete', {
            description: `${s.focusLenMin} minutes logged. Take a short break.`,
          })
          get().pushNotification({
            kind: 'focus',
            title: 'Focus session complete',
            body: `${s.focusLenMin} minutes logged · ${s.focusSessionsToday + 1} session${s.focusSessionsToday + 1 === 1 ? '' : 's'} today`,
            tab: 'home',
          })
          const { hm, streak } = bumpToday(s.studyHeatmap, s.focusLenMin)
          return {
            focusLeft: s.focusLenMin * 60,
            focusRunning: false,
            focusSessionsToday: s.focusSessionsToday + 1,
            focusSessionsTotal: s.focusSessionsTotal + 1,
            hoursToday: Math.min(s.dailyGoalHours + 2, s.hoursToday + s.focusLenMin / 60),
            studyHeatmap: hm,
            streak,
          }
        }),

      shortcutsOpen: false,
      setShortcuts: (v) => set({ shortcutsOpen: v }),
      attemptActive: false,
      setAttemptActive: (v) => set({ attemptActive: v }),

      nightOwlCount: 10, // grandfathered (Night Owl already earned)
      earlyBirdCount: 3, // matches the seeded 0.3 progress
      lastOwlDay: null,
      lastBirdDay: null,
      recordActivity: () => {
        const s = get()
        const now = new Date()
        const hour = now.getHours()
        const day = now.toDateString()
        const patch: Partial<DeltaState> = {}
        // after midnight (00:00–04:59) — once per calendar day
        if (hour < 5 && s.lastOwlDay !== day) {
          patch.lastOwlDay = day
          patch.nightOwlCount = s.nightOwlCount + 1
        }
        // before 6 AM (04:00–05:59) — once per calendar day
        if (hour >= 4 && hour < 6 && s.lastBirdDay !== day) {
          patch.lastBirdDay = day
          patch.earlyBirdCount = s.earlyBirdCount + 1
        }
        if (Object.keys(patch).length) {
          set(patch)
          get().checkAchievements()
        }
      },

      unlockedExtra: {},
      checkAchievements: () => {
        const s = get()
        const pct = s.subjectProgress()
        const stats = collectStats({
          videoProgress: s.videoProgress,
          history: s.history,
          notes: s.notes,
          streak: s.streak,
          focusSessionsTotal: s.focusSessionsTotal,
          hoursTotal: s.totalHours(),
          subjectPct: pct,
          doubtsAsked: s.doubtsAsked,
          earlyBirdCount: s.earlyBirdCount,
          nightOwlCount: s.nightOwlCount,
        })
        const newly: string[] = []
        const map: Record<string, string> = { ...s.unlockedExtra }
        get().achievements.forEach((a) => {
          if (a.earned || map[a.id]) return
          if (liveProgressFor(a.id, stats) >= 1) {
            map[a.id] = new Date().toISOString()
            newly.push(a.title)
          }
        })
        if (newly.length) {
          set({ unlockedExtra: map })
          newly.forEach((title, i) => {
            setTimeout(() => {
              toast(`Achievement unlocked — ${title}`, {
                description: 'View it in Analytics — You vs. You.',
              })
            }, i * 400)
            get().pushNotification({
              kind: 'achievement',
              title: `Achievement unlocked — ${title}`,
              body: 'Tap to view it in your Analytics collection.',
              tab: 'analytics',
            })
          })
        }
      },

      // --- notification center ---
      notifications: seedNotifications(),
      notifOpen: false,
      setNotifOpen: (v) => set({ notifOpen: v }),
      // Muted kinds (notifPrefs) never enter the inbox. Fail-open on missing keys
      // so a partially-persisted prefs object can't silently swallow events.
      pushNotification: (n) => {
        if (get().notifPrefs[n.kind] === false) return
        set((s) => ({
          notifications: [
            {
              ...n,
              id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              at: Date.now(),
              read: false,
            },
            ...s.notifications,
          ].slice(0, 60),
        }))
      },

      notifPrefs: {
        achievement: true,
        milestone: true,
        test: true,
        focus: true,
        lecture: true,
        live: true,
        doubt: true,
        day: true,
        system: true,
      },
      setNotifPref: (kind, enabled) =>
        set((s) => ({ notifPrefs: { ...s.notifPrefs, [kind]: enabled } })),
      setAllNotifPrefs: (enabled) =>
        set((s) => {
          const all = {} as Record<NotificationKind, boolean>
          ;(Object.keys(s.notifPrefs) as NotificationKind[]).forEach((k) => {
            all[k] = enabled
          })
          return { notifPrefs: all }
        }),

      notifNoCollapse: {
        achievement: false,
        milestone: false,
        test: false,
        focus: false,
        lecture: false,
        live: false,
        doubt: false,
        day: false,
        system: false,
      },
      setNotifNoCollapse: (kind, v) =>
        set((s) => ({ notifNoCollapse: { ...s.notifNoCollapse, [kind]: v } })),

      autoCloudSave: false,
      setAutoCloudSave: (v) => set({ autoCloudSave: v }),
      lastAutoSaveAt: null,

      // --- data backup ---
      // Accepts an exported JSON object and copies over ONLY known data keys;
      // unknown keys and functions are dropped, so a crafted file can't inject
      // behaviour. Shallow-merged by zustand — missing keys keep current values.
      applyBackup: (data) =>
        set((s) => {
          const ALLOWED: readonly (keyof DeltaState)[] = [
            'videoProgress', 'streak', 'dailyGoalHours', 'hoursToday',
            'customCountdownDate', 'countdownLabel', 'notes', 'quickScratch',
            'history', 'widgets', 'gridMode', 'onboardingDone', 'customCurriculum', 'selectedSubjects', 'liveAttended',
            'profile', 'focusLenMin', 'focusLeft', 'focusSessionsToday',
            'focusSessionsTotal', 'unlockedExtra', 'doubts', 'votedDoubts',
            'doubtsAsked', 'points', 'pointsToday', 'nightOwlCount',
            'earlyBirdCount', 'lastOwlDay', 'lastBirdDay', 'notifications',
            'lastActiveDay', 'nextClassIdx', 'notifPrefs', 'reduceMotion',
            'density', 'streakWeek', 'notifNoCollapse', 'autoCloudSave',
            'lastAutoSaveAt', 'accent', 'uiScale',
          ]
          const patch: Record<string, unknown> = {}
          ALLOWED.forEach((k) => {
            const v = data[k as string]
            if (v !== undefined && typeof v !== 'function') patch[k as string] = v
          })
          if (patch.uiScale !== undefined) patch.uiScale = coerceUiScale(patch.uiScale)
          // The heatmap (device-local) owns the streak (Task 29) — a restored
          // backup file can never override the count, only the heatmap can.
          patch.streak = computeStreak(ensureThroughToday(s.studyHeatmap))
          return patch as Partial<DeltaState>
        }),

      // Seeded from the OS at first boot (prefers-reduced-motion); the
      // user's explicit toggle always wins afterwards — see the
      // motion-reduced / motion-opt-out contract in +layout.svelte.
      reduceMotion:
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      setReduceMotion: (v) => set({ reduceMotion: v }),

      accent: DEFAULT_ACCENT,
      setAccent: (a) => set({ accent: coerceAccent(a) }),

      density: 'comfortable',
      setDensity: (d) => set({ density: d }),

      uiScale: DEFAULT_UI_SCALE,
      setUiScale: (s) => set({ uiScale: coerceUiScale(s) }),
      resetAppearance: () =>
        set({
          uiScale: DEFAULT_UI_SCALE,
          density: 'comfortable',
          accent: DEFAULT_ACCENT,
          reduceMotion: false,
        }),

      // Mon–Sat study days, Sunday rest — matches the pre-editor default render
      streakWeek: [true, true, true, true, true, true, false],
      setStreakWeek: (days) => set({ streakWeek: days.slice(0, 7) }),
      markNotificationRead: (id) =>
        set((s) => ({
          notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        })),
      markAllNotificationsRead: () =>
        set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),
      clearNotifications: () => set({ notifications: [] }),

      // --- day rollover ---
      lastActiveDay: null,
      rollDay: () => {
        const s = get()
        const today = new Date().toDateString()
        if (s.lastActiveDay === today) return
        const firstRun = !s.lastActiveDay // migrating users: stamp without nuking counters
        // Task 29: the heatmap owns the streak — pad the series through the
        // new day and re-derive; no manual +1/0 bookkeeping anymore. Skip
        // while the catalog hasn't hydrated (hydrateContent computes it).
        const hm = s.studyHeatmap.length ? ensureThroughToday(s.studyHeatmap) : null
        const streak = hm ? computeStreak(hm) : s.streak
        set(
          firstRun
            ? { lastActiveDay: today, ...(hm ? { studyHeatmap: hm, streak } : {}) }
            : {
                lastActiveDay: today,
                ...(hm ? { studyHeatmap: hm, streak } : {}),
                hoursToday: 0,
                pointsToday: 0,
                focusSessionsToday: 0,
              }
        )
        if (!firstRun && hm) {
          const yesterdayActive = hm.length >= 2 && hm[hm.length - 2]!.minutes > 0
          get().pushNotification({
            kind: 'day',
            title: yesterdayActive ? `New study day — streak stands at ${streak}` : 'New study day',
            body: yesterdayActive
              ? "Yesterday counted. Today's hours, points and focus counters were reset."
              : 'Yesterday had no study time — the streak reset. Today is a fresh start. Counters were reset.',
            tab: 'home',
          })
        }
      },

      // --- next-class cycling ---
      nextClassIdx: 0,
      cycleNextClass: (dir) => set((s) => ({ nextClassIdx: s.nextClassIdx + dir })),

      libraryView: 'lectures',
      setLibraryView: (v) => set({ libraryView: v === ('live' as any) ? 'lectures' : v }),
    }),
    {
      name: 'project-delta-v2',
      // v0 → v1: the leaderboard subsystem was removed. Existing persisted
      // state migrates in place — old leaderboard widgets map to their
      // self-comparison successors, retired 'rank' notification prefs are
      // stripped, rank-kind inbox items are dropped. Without this, old
      // persisted rank notifications would crash the panel (KIND_META lookup)
      // and old widget types would render empty cards.
      // v1/v2 → v3: the comparison surfaces collapsed into Analytics (Task 16
      // merged achievements into Progress; Task 17 merged Progress into
      // Analytics) — persisted notifications that deep-jump to 'achievements'
      // or 'progress' now target 'analytics'.
      // v3 → v4: the Live subsystem folded into the Library (Task 19) —
      // persisted notifications that deep-jump to 'live' now target
      // 'library' (the merged page opens into its live view via the
      // notification's kind). (activeTab is not persisted, so no tab-value
      // mapping is needed.)
      // v4 → v5: Task 34 redesigned the default dashboard canvas (reference-
      // inspired internal layout: KPI band, hero chart, goal gauge, insights,
      // usage bars, active-days, exam details). The persisted widget layout
      // is dropped so existing boots pick up the new DEFAULT_WIDGETS — the
      // Playground can re-add momentum / custom countdown, which left the
      // default canvas.
      version: 9,
      migrate: (persisted: unknown, version: number) => {
        const s = { ...((persisted ?? {}) as Record<string, unknown>) }
        // v8→v9: Learning and Library merged into one /learning page — route
        // old notification deep-links that target 'library' to 'learning'.
        if (version < 9 && Array.isArray(s.notifications)) {
          s.notifications = (s.notifications as { tab?: string }[]).map((n) =>
            n.tab === 'library' ? { ...n, tab: 'learning' } : n
          )
        }
        // v7→v8: UI scale moved from preset ids ('auto' | '85' | '90' | '100')
        // to a manual 1–100 percentage.
        if (version < 8) s.uiScale = coerceUiScale(s.uiScale)
        // Task 37 — v6→v7: overlap fixes — finale row (focusTimer + heatmap)
        // raised 210→240 so the stacked focus layout (needed below ~1330px
        // viewports where the 620px card squeezes under the 520px row-layout
        // threshold) fits without clipping. Drop saved widget layouts so
        // every boot picks up the corrected DEFAULT_WIDGETS.
        if (version < 7) delete s.widgets
        // Task 36 — v5→v6: the persisted canvas carries Task 34 coordinates
        // (110h active-days clip, cramped live card). Drop saved widget
        // layouts so every boot picks up the improvised DEFAULT_WIDGETS;
        // Playground customizations can be re-made from the fresh canvas.
        if (version < 6) delete s.widgets
        if (version < 5) delete s.widgets
        if (Array.isArray(s.widgets)) {
          s.widgets = (s.widgets as { type: string }[]).map((w) => ({
            ...w,
            type:
              w.type === 'leaderPeek'
                ? 'momentum'
                : w.type === 'batchRank'
                  ? 'personalBest'
                  : w.type,
          }))
        }
        const stripRank = (o: unknown) => {
          if (o && typeof o === 'object') {
            const c = { ...(o as Record<string, unknown>) }
            delete c.rank
            return c
          }
          return o
        }
        s.notifPrefs = stripRank(s.notifPrefs)
        s.notifNoCollapse = stripRank(s.notifNoCollapse)
        if (Array.isArray(s.notifications)) {
          s.notifications = (s.notifications as { kind: string; tab?: string }[])
            .filter((n) => n.kind !== 'rank')
            .map((n) =>
              n.tab === 'leaderboard' || n.tab === 'achievements' || n.tab === 'progress' || n.tab === 'live'
                ? { ...n, tab: n.tab === 'live' ? 'library' : 'analytics' }
                : n
            )
        }
        return s
      },
      partialize: (s) => ({
        // Content catalog cache — revalidated from the generated payload on
        // every boot so the catalog is always fresh.
        subjects: s.subjects,
        chapters: s.chapters,
        videos: s.videos,
        tests: s.tests,
        liveSessions: s.liveSessions,
        achievements: s.achievements,
        activity: s.activity,
        studyHours: s.studyHours,
        scoreTrend: s.scoreTrend,
        subjectCompletion: s.subjectCompletion,
        studyHeatmap: s.studyHeatmap,
        videoProgress: s.videoProgress,
        streak: s.streak,
        dailyGoalHours: s.dailyGoalHours,
        hoursToday: s.hoursToday,
        customCountdownDate: s.customCountdownDate,
        countdownLabel: s.countdownLabel,
        notes: s.notes,
        quickScratch: s.quickScratch,
        history: s.history,
        widgets: s.widgets,
        gridMode: s.gridMode,
        onboardingDone: s.onboardingDone,
        customCurriculum: s.customCurriculum,
        selectedSubjects: s.selectedSubjects,
        liveAttended: s.liveAttended,
        profile: s.profile,
        focusLenMin: s.focusLenMin,
        focusLeft: s.focusLeft,
        focusSessionsToday: s.focusSessionsToday,
        focusSessionsTotal: s.focusSessionsTotal,
        unlockedExtra: s.unlockedExtra,
        doubts: s.doubts,
        votedDoubts: s.votedDoubts,
        doubtsAsked: s.doubtsAsked,
        points: s.points,
        pointsToday: s.pointsToday,
        claimedQuestsByDate: s.claimedQuestsByDate,
        soundEnabled: s.soundEnabled,
        dashboardView: s.dashboardView,
        nightOwlCount: s.nightOwlCount,
        earlyBirdCount: s.earlyBirdCount,
        lastOwlDay: s.lastOwlDay,
        lastBirdDay: s.lastBirdDay,
        // Task 6 fix: these three were silently dropped before — the inbox reset
        // to seeds on every reload and rollDay() never saw a stored lastActiveDay.
        notifications: s.notifications,
        lastActiveDay: s.lastActiveDay,
        nextClassIdx: s.nextClassIdx,
        notifPrefs: s.notifPrefs,
        reduceMotion: s.reduceMotion,
        density: s.density,
        accent: s.accent,
        uiScale: s.uiScale,
        streakWeek: s.streakWeek,
        notifNoCollapse: s.notifNoCollapse,
        autoCloudSave: s.autoCloudSave,
        lastAutoSaveAt: s.lastAutoSaveAt,
        localRowsSeeded: s.localRowsSeeded,
      }),
    }
  )
)

// --- Derived values (Svelte side) -------------------------------------------
// The reactive bridge in store.svelte.ts recomputes these on every store emit;
// components read them via the `useXxx()` helpers exported there.

export function computeSubjectProgress(): Record<SubjectId, number> {
        return appStore.getState().subjectProgress()
}

export function computeTotalHours(): number {
        return appStore.getState().totalHours()
}

// Dev-only handle for QA automation / console experiments.
if (typeof window !== 'undefined') {
        ;(window as unknown as Record<string, unknown>).__delta = appStore
}
