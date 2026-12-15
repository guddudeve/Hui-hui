// Shared content TYPE definitions + tiny pure utilities.
// Types and pure helpers only — NO data. The content is generated in the
// browser (src/lib/local-content.ts -> mock-data generators) and hydrated
// into the zustand store on boot, then persisted in localStorage.

export type SubjectId = string

export interface Subject {
  id: SubjectId
  name: string
  icon: string
  color: string
  topics?: string[]
}

export interface Chapter {
  id: string
  subjectId: SubjectId
  number: number
  title: string
  topicCount: number
  durationMin: number
}

export interface Video {
  id: string
  chapterId: string
  subjectId: SubjectId
  number: number
  title: string
  instructor: string
  durationSec: number
}

export interface TestItem {
  id: string
  name: string
  type: string
  subject: string
  questionCount: number
  durationMin: number
  deadlineHours: number | null // null = no deadline
  difficulty: 'Easy' | 'Moderate' | 'Hard'
}

export interface Question {
  id: string
  text: string
  options: string[]
  correctIndex: number
  explanation: string
  subject: string
}

export interface NoteItem {
  id: string
  title: string
  subject: string
  content: string
  tags: string[]
  // Optional so older persisted notes stay compatible — undefined behaves
  // exactly like false everywhere it's read.
  pinned?: boolean
  updatedAt: number
}

// One threaded answer on a doubt (Task 48). Stored inside Doubt.replies as a
// nested list stored inside the doubt row.
export interface DoubtReplyItem {
  id: string
  text: string
  author: string
  mine: boolean // authored by the current profile (shows the "Yours" chip)
  at: number // epoch ms — relative time is computed at render
}

export interface DoubtItem {
  id: string
  text: string
  subject: string
  asker: string
  answers: number
  upvotes: number
  hoursAgo: number
  resolved: boolean
  mine: boolean
  // Task 48 — optional so pre-thread persisted rows stay compatible; the
  // hydrate merge replaces known ids with catalog rows that always carry it.
  replies?: DoubtReplyItem[]
  // id of the asker-endorsed reply (mine doubts only; implies resolved)
  acceptedReplyId?: string
}

export interface Achievement {
  id: string
  title: string
  description: string
  category: 'Study Streak' | 'Test Mastery' | 'Subject Expert' | 'Special'
  rarity: 'Common' | 'Rare' | 'Epic' | 'Legendary'
  icon: string
  earned: boolean
  earnedAt: string | null
  progress: number // 0..1 toward unlock when locked
}

export interface LiveSession {
  id: string
  subject: string
  topic: string
  instructor: string
  startsInHours: number
  viewers: number
  isLive: boolean
}

export interface ActivityItem {
  id: string
  type: string
  label: string
  minutesAgo: number
}

export interface HeatCell {
  date: string // ISO yyyy-mm-dd
  minutes: number
}

// The milestone ladder is PRODUCT CONFIGURATION (personal XP thresholds
// celebrated on the Growth Journey), not mock data — it stays a constant.
export const PERSONAL_MILESTONES = [3000, 3500, 4000, 5000, 7500, 10000]

export function fmtDuration(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
