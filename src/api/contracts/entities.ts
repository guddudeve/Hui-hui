// ============================================================================
// API CONTRACTS — domain entities (master-spec §13 "API contracts").
// ----------------------------------------------------------------------------
// PURE TYPES. Zero imports from the app, zero runtime code, no mock data.
// These shapes are the shared border between the UI and the local adapters in
// src/services/*, so every component keeps compiling untouched.
//
// Naming rule: entities that ALREADY live in `src/lib/content-types.ts`
// (Subject, Chapter, Video, NoteItem, DoubtItem …) stay there — they are the
// proven, persisted shapes the running app already speaks. This file adds the
// entities the new platform layers need (providers, player, focus, packages).
// ============================================================================

// --- Providers (master-spec §17 "capability-based integrations") ------------

/**
 * Capability flags a learning provider MAY support. The UI adapts to this
 * set at runtime — nothing assumes a uniform feature matrix.
 */
export interface ProviderCapabilities {
  /** Provider metadata is available (name, description, icon). */
  metadata: boolean
  /** Course/subject listing is available. */
  courseListing: boolean
  /** Chapter/lecture listing is available. */
  lectureListing: boolean
  /** A player surface exists (embed or mock) — watching is possible. */
  playback: boolean
  /** Play/pause transport control is supported (false ⇒ view-only surface). */
  playbackControl: boolean
  /** Seeking to an arbitrary position is supported. */
  seek: boolean
  /** Playback position can be persisted and resumed. */
  playbackPosition: boolean
  /** Timestamped bookmarks are supported. */
  bookmarks: boolean
  /** The provider requires (and exposes) an authentication flow. */
  authentication: boolean
}

export type ProviderConnectionState = 'connected' | 'disconnected' | 'requires-auth'

/** Static descriptor for a connected (or connectable) learning provider. */
export interface ProviderDescriptor {
  id: string
  name: string
  kind: 'local' | 'youtube' | 'platform' | 'mock'
  description: string
  capabilities: ProviderCapabilities
  connection: ProviderConnectionState
}

// --- Learning tree (provider-normalized) -------------------------------------

export interface LearningCourse {
  id: string
  providerId: string
  title: string
  subject: string
  description: string
  instructor: string
  lectureCount: number
  totalMinutes: number
  /** 0..1 — provider-reported completion for the current user. */
  progressFraction: number
}

export interface LearningChapter {
  id: string
  courseId: string
  index: number
  title: string
  lectureCount: number
  totalMinutes: number
}

export interface LearningLecture {
  id: string
  providerId: string
  courseId: string
  chapterId: string
  index: number
  title: string
  instructor: string
  durationSec: number
  completed: boolean
  /** Last known playback position in seconds (resume point). */
  positionSec?: number
}

/** A timestamped bookmark pinned inside a lecture. */
export interface LectureBookmark {
  id: string
  lectureId: string
  positionSec: number
  label: string
  createdAt: number // epoch ms
}

// --- Player abstraction (master-spec §13 "future media architecture") --------

export type PlayerTransportState = 'idle' | 'ready' | 'playing' | 'paused' | 'ended' | 'error'

/** Point-in-time snapshot of a player session (statusbar / sync payloads). */
export interface PlayerStateSnapshot {
  lectureId: string
  state: PlayerTransportState
  positionSec: number
  durationSec: number
  rate: number
}

// --- Focus sessions (master-spec §11F) ----------------------------------------

export type FocusModeId = 'deep' | 'standard' | 'quick' | 'custom'

export interface FocusModePreset {
  id: FocusModeId
  label: string
  /** Planned focus block in minutes. */
  focusMin: number
  /** Planned break after a completed block, in minutes. */
  breakMin: number
  description: string
}

/** One logged focus/break block — the unit of session history and stats. */
export interface FocusSessionRecord {
  id: string
  kind: 'focus' | 'break'
  mode: FocusModeId
  startedAt: number // epoch ms
  endedAt: number // epoch ms
  plannedMin: number
  /** Actual minutes — partial blocks (early stop) log what actually elapsed. */
  actualMin: number
  completed: boolean
}

// --- Packages (master-spec §9) -------------------------------------------------
// The runtime manifest lives in platform/schemas (zod-validated); this is the
// durable RECORD of a local package install.

export interface InstalledPackageRecord {
  id: string
  version: string
  enabled: boolean
  installedAt: number
  updatedAt: number
  /** Versions previously installed, newest first (rollback metadata). */
  history: string[]
  /** True when the user changed something a package update must preserve. */
  hasUserOverrides: boolean
}
