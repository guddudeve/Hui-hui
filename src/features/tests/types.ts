// Shared types for the /tests rebuild. The page component (presentational
// children included) passes ResultData snapshots between the attempt engine,
// the results screen and the live analysis review — history rows deliberately
// do NOT carry questions/explanations, so a live review only exists in memory.
import type { Question, TestItem } from '@/data/content/content-types'

export type View = 'available' | 'attempt' | 'results' | 'history' | 'analysis'

export interface ResultData {
	test: TestItem
	questions: Question[]
	answers: Record<number, number>
	marked: Record<number, boolean>
	correct: number
	wrong: number
	unattempted: number
	score: number
	total: number
	timeTaken: number
}
