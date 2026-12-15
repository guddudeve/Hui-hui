// Frontend-only content catalog.
// The deterministic generators in mock-data.ts (fixed mulberry32 seed) ARE
// the content store: every boot rebuilds the same catalog in the browser,
// online or offline. The store's hydrateContent() owns the merge policy —
// user rows (notes/doubts/history) stay local-truth and are only seeded from
// this payload exactly once per device.

import type { ContentPayload } from '../../state/store'
import {
  SUBJECTS,
  chapters,
  videos,
  tests,
  liveSessions,
  achievements,
  activity,
  testHistory,
  notes,
  doubts,
  studyHours,
  scoreTrend,
  subjectCompletion,
  studyHeatmap,
} from './mock-data'

/** Build the full content payload the app hydrates on boot. Pure assembly —
 *  every array is already generated at mock-data module init. */
export function localContentPayload(): ContentPayload {
  return {
    subjects: SUBJECTS,
    chapters,
    videos,
    tests,
    liveSessions,
    achievements,
    activity,
    history: testHistory,
    notes,
    doubts,
    studyHours,
    scoreTrend,
    subjectCompletion,
    studyHeatmap,
  }
}
