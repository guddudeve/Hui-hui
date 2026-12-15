// ============================================================================
// LEARNING — mock player service (master-spec §13 "future media architecture").
// ----------------------------------------------------------------------------
// MockPlayerController implements the PlayerController contract from
// src/lib/api/contracts/providers.ts over a timer: position advances one
// second per real second (multiplied by the active rate) while playing.
// Nothing here renders anything — the UI only sends commands and subscribes,
// exactly like it will against a future IPC/WS-backed local media process.
//
// Capability honesty (spec §11B/§17): `send()` guards every command against
// the provider capabilities that created the session. Unsupported commands
// never throw into the UI — they emit an `error` event and no-op, so a
// degraded (view-only) provider degrades the surface, never the page.
// ============================================================================
import type {
  LearningLecture,
  PlayerTransportState,
  ProviderCapabilities,
} from '@/api/contracts/entities'
import type { PlayerCommand, PlayerController, PlayerEvent } from '@/api/contracts/providers'
import { deltaBus } from '@/platform/core/event-bus'
import { logger } from '@/platform/core/logger'

const log = logger.scoped('learning-player')

/** Construction options — filled in by the provider adapter. */
export interface MockPlayerOptions {
  /** Resume point in seconds (already capability-checked by the adapter). */
  startAtSec?: number
  /** View-only surfaces (no playbackControl) start playing on their own. */
  autoStart?: boolean
  /** Used only for honest error messages. */
  providerName?: string
}

/** Bus-compatible transport states (the contract adds ready/error). */
type BusState = 'idle' | 'playing' | 'paused' | 'ended'

function isBusState(state: PlayerTransportState): state is BusState {
  return state === 'idle' || state === 'playing' || state === 'paused' || state === 'ended'
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

const TICK_MS = 1000

export class MockPlayerController implements PlayerController {
  readonly lectureId: string

  private readonly durationSec: number
  private readonly caps: ProviderCapabilities
  private readonly providerName: string
  private readonly opts: MockPlayerOptions

  private state: PlayerTransportState = 'idle'
  private positionSec: number
  private rate = 1
  private timer: ReturnType<typeof setInterval> | null = null
  private readyTimer: ReturnType<typeof setTimeout> | null = null
  private readonly listeners = new Set<(event: PlayerEvent) => void>()

  constructor(lecture: LearningLecture, caps: ProviderCapabilities, opts: MockPlayerOptions = {}) {
    this.lectureId = lecture.id
    this.durationSec = Math.max(1, Math.floor(lecture.durationSec))
    this.caps = caps
    this.providerName = opts.providerName ?? 'The provider'
    this.opts = opts
    this.positionSec = clamp(Math.floor(opts.startAtSec ?? 0), 0, this.durationSec)
    // `ready` must arrive AFTER createPlayer() resolves so the UI's subscribe
    // sees it — deferred one macrotask instead of fired inside the constructor.
    this.readyTimer = setTimeout(() => {
      this.readyTimer = null
      this.transition('ready')
      this.emit({ type: 'ready', durationSec: this.durationSec })
      if (this.opts.autoStart) this.begin()
    }, 0)
  }

  send(command: PlayerCommand): void {
    switch (command.type) {
      case 'play': {
        if (!this.caps.playbackControl) return this.unsupported('play', 'playbackControl')
        if (this.state === 'ended') this.positionSec = 0 // replay from the top
        this.begin()
        break
      }
      case 'pause': {
        if (!this.caps.playbackControl) return this.unsupported('pause', 'playbackControl')
        if (this.state !== 'playing') return
        this.halt('paused')
        break
      }
      case 'seek': {
        if (!this.caps.seek) return this.unsupported('seek', 'seek')
        this.positionSec = clamp(Math.floor(command.toSec), 0, this.durationSec)
        if (this.state === 'ended' && this.positionSec < this.durationSec) {
          // seeking back from the end re-arms the surface as paused
          this.transition('paused')
        }
        this.emit({ type: 'time', positionSec: this.positionSec, durationSec: this.durationSec })
        break
      }
      case 'rate': {
        if (!this.caps.playbackControl) return this.unsupported('rate', 'playbackControl')
        if (command.value > 0) this.rate = command.value
        break
      }
      case 'stop': {
        if (!this.caps.playbackControl) return this.unsupported('stop', 'playbackControl')
        this.halt('idle')
        break
      }
    }
  }

  subscribe(listener: (event: PlayerEvent) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  snapshot(): { state: PlayerTransportState; positionSec: number; durationSec: number } {
    return { state: this.state, positionSec: Math.floor(this.positionSec), durationSec: this.durationSec }
  }

  dispose(): void {
    if (this.readyTimer !== null) {
      clearTimeout(this.readyTimer)
      this.readyTimer = null
    }
    this.stopTimer()
    this.listeners.clear()
    log.debug(`player for ${this.lectureId} disposed`)
  }

  // --- internals ---------------------------------------------------------------

  private begin(): void {
    if (this.state === 'playing') return
    if (this.state === 'ended') return
    this.transition('playing')
    this.stopTimer()
    this.timer = setInterval(() => {
      // one real second of transport, times the active rate
      this.positionSec = Math.min(this.durationSec, this.positionSec + this.rate)
      this.emit({ type: 'time', positionSec: this.positionSec, durationSec: this.durationSec })
      if (this.positionSec >= this.durationSec) {
        this.stopTimer()
        this.transition('ended')
        this.emit({ type: 'ended' })
      }
    }, TICK_MS)
  }

  private halt(next: PlayerTransportState): void {
    this.stopTimer()
    this.transition(next)
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private transition(next: PlayerTransportState): void {
    if (this.state === next) return
    this.state = next
    this.emit({ type: 'state', state: next })
    // Cross-layer signal (statusbar chips) — only the bus-compatible subset.
    if (isBusState(next)) {
      deltaBus.emit('player:state', { lectureId: this.lectureId, state: next })
    }
  }

  private unsupported(command: string, capability: string): void {
    const message = `${this.providerName} does not support "${capability}" — the "${command}" command was ignored`
    log.debug(message)
    this.emit({ type: 'error', message })
  }

  private emit(event: PlayerEvent): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(event)
      } catch (err) {
        // one broken subscriber must never break the player loop
        log.error('player listener threw', err)
      }
    }
  }
}
