// ============================================================================
// API CONTRACTS — learning providers & the player service (master-spec §13/§17).
// ----------------------------------------------------------------------------
// The UI never talks to a concrete provider or player implementation. It talks
// to these interfaces. They are implemented by local mock adapters
// (src/services/learning/*). Capability-aware code branches on
// `descriptor.capabilities`, never on provider identity.
//
// IMPORTANT (spec §11B): future real integrations must use official APIs,
// permitted embeds or authorized methods. These contracts deliberately expose
// NO capture/transcode/retransmit operations — only the transport controls a
// licensed embed surface would legitimately expose.
// ============================================================================

import type {
  LearningChapter,
  LearningCourse,
  LearningLecture,
  PlayerTransportState,
  ProviderCapabilities,
  ProviderDescriptor,
} from './entities'

// --- Learning provider adapter -------------------------------------------------

/**
 * One connected learning source. Every method documents the capability it
 * requires; implementations throw CapabilityError when the declared
 * capability set does not include it (the base class provides a `guard()`
 * helper so the rule is enforced in one place, not per-adapter).
 */
export interface LearningProviderAdapter {
  readonly descriptor: ProviderDescriptor

  /** Requires `courseListing`. */
  listCourses(): Promise<LearningCourse[]>
  /** Requires `courseListing` + `lectureListing`. */
  listChapters(courseId: string): Promise<LearningChapter[]>
  /** Requires `lectureListing`. */
  listLectures(chapterId: string): Promise<LearningLecture[]>
  /** Requires `lectureListing`. Null when the lecture is unknown. */
  getLecture(lectureId: string): Promise<LearningLecture | null>
  /**
   * Requires `playback`. Creates a player session bound to one lecture.
   * The controller's SUPPORTED TRANSPORT depends on capabilities:
   * `playbackControl` gates play/pause/rate, `seek` gates seek.
   */
  createPlayer(lecture: LearningLecture): Promise<PlayerController>
}

// --- Player abstraction ----------------------------------------------------------

export type PlayerCommand =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'seek'; toSec: number }
  | { type: 'rate'; value: number }
  | { type: 'stop' }

export type PlayerEvent =
  | { type: 'ready'; durationSec: number }
  | { type: 'state'; state: PlayerTransportState }
  | { type: 'time'; positionSec: number; durationSec: number }
  | { type: 'ended' }
  | { type: 'error'; message: string }

/**
 * A handle to ONE playback session. The UI holds no player internals — it
 * sends commands and subscribes to events. The future local media process
 * (spec §13 "future media architecture") implements this exact interface over
 * IPC/WS; today's MockPlayerController simulates transport over timers.
 */
export interface PlayerController {
  readonly lectureId: string
  send(command: PlayerCommand): void
  subscribe(listener: (event: PlayerEvent) => void): () => void
  /** Snapshot of the current transport (poll-friendly for statusbar chips). */
  snapshot(): { state: PlayerTransportState; positionSec: number; durationSec: number }
  dispose(): void
}

// --- Capability guard helper (shared by all adapters) -----------------------------

/**
 * Throws CapabilityError when `capabilities[cap]` is false. Adapters call this
 * at the top of every capability-gated method so degradation is systematic.
 */
export function requireCapability(
  capabilities: ProviderCapabilities,
  cap: keyof ProviderCapabilities,
  providerName: string,
): void {
  if (!capabilities[cap]) {
    const err = new (class extends Error {
      readonly code = 'CAPABILITY' as const
      readonly capability = cap
      readonly provider = providerName
    })(`${providerName} does not support "${cap}"`)
    throw err
  }
}
