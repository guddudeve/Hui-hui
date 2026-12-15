// ============================================================================
// PLATFORM CORE — typed event bus (master-spec §4B "event management").
// ----------------------------------------------------------------------------
// Widgets, services and shell chrome communicate through typed pub/sub instead
// of importing each other (widgets "should communicate through defined
// interfaces and events"). One global bus (`deltaBus`) carries cross-cutting
// signals; domain-heavy chatter stays inside its service to keep the global
// map small and greppable.
// ============================================================================

export type Unsubscribe = () => void

export interface EventBus<M extends Record<string, unknown>> {
  /** Subscribe to one event. Returns an unsubscribe handle. */
  on<K extends keyof M>(event: K, listener: (payload: M[K]) => void): Unsubscribe
  /** Subscribe for exactly one emission. */
  once<K extends keyof M>(event: K, listener: (payload: M[K]) => void): Unsubscribe
  /** Emit an event. Listener exceptions are isolated (never break the emitter). */
  emit<K extends keyof M>(event: K, payload: M[K]): void
  /** Remove one listener. */
  off<K extends keyof M>(event: K, listener: (payload: M[K]) => void): void
}

export function createEventBus<M extends Record<string, unknown>>(): EventBus<M> {
  const listeners = new Map<keyof M, Set<(payload: never) => void>>()

  return {
    on(event, listener) {
      let set = listeners.get(event)
      if (!set) {
        set = new Set()
        listeners.set(event, set)
      }
      set.add(listener as (payload: never) => void)
      return () => set!.delete(listener as (payload: never) => void)
    },
    once(event, listener) {
      const off = this.on(event, (payload) => {
        off()
        listener(payload)
      })
      return off
    },
    emit(event, payload) {
      const set = listeners.get(event)
      if (!set) return
      for (const listener of [...set]) {
        try {
          ;(listener as (p: M[typeof event]) => void)(payload)
        } catch (err) {
          // One broken subscriber must never break the emitter (spec §19).
          console.error(`[delta:event-bus] listener for "${String(event)}" threw`, err)
        }
      }
    },
    off(event, listener) {
      listeners.get(event)?.delete(listener as (payload: never) => void)
    },
  }
}

// ----------------------------------------------------------------------------
// The GLOBAL bus — cross-layer signals only. Adding an event here is an
// architectural decision: it must be useful to at least two independent
// modules (e.g. the statusbar reacting to focus sessions the focus service
// logged, without either importing the other).
// ----------------------------------------------------------------------------
// A type alias (not interface) so the literal keys satisfy Record<string, unknown>.
export type DeltaEvents = {
  /** The command palette should open (triggered from TopNav or Cmd/Ctrl+K). */
  'palette:open': { source: 'shortcut' | 'topbar' | 'action' }
  /** A package was enabled/disabled/updated — engines re-resolve on this. */
  'packages:changed': { ids: string[] }
  /** A focus session completed (payload carries the logged record). */
  'focus:completed': { minutes: number; mode: string }
  /** A mock player changed transport state (statusbar indicator). */
  'player:state': { lectureId: string; state: 'idle' | 'playing' | 'paused' | 'ended' }
  /** A declarative page definition was loaded + validated (engine diagnostics). */
  'page:loaded': { pageId: string; widgetCount: number }
}

export const deltaBus = createEventBus<DeltaEvents>()
