// Reactive media-query primitive (Solid 2.0, no framework-internal imports —
// we ship our own tiny class; semantics match Svelte's MediaQuery).
//
// Usage: const isDesktop = mediaQuery('(min-width: 1024px)') → isDesktop.current

import { createRoot, createSignal } from 'solid-js'

export class MediaQuery {
        #mql: MediaQueryList | null = null
        // PORT-NOTE (Solid 2.0-rc): the constructor legitimately initializes its
        // own signal from wherever it's first constructed (module scope OR a
        // component body). The `ownedWrite` option marks that intentional
        // initialization so the REACTIVE_WRITE_IN_OWNED_SCOPE dev diagnostic
        // doesn't fire — the change listener writes stay event-driven.
        #value = createSignal(false, { ownedWrite: true })
        #onChange = () => {
                this.#setValue(this.#mql?.matches ?? false)
        }

        constructor(query: string) {
                if (typeof window !== 'undefined') {
                        this.#mql = window.matchMedia(query)
                        // Own the wiring (initial write + listener registration) so the
                        // first signal write never happens under a caller's owned scope.
                        createRoot(() => {
                                this.#mql = window.matchMedia(query)
                                this.#setValue(this.#mql.matches)
                                this.#mql.addEventListener('change', this.#onChange)
                        })
                }
        }

        #setValue(v: boolean): void {
                this.#value[1](v)
        }

        get current(): boolean {
                return this.#value[0]()
        }
}

export function mediaQuery(query: string): MediaQuery {
        return new MediaQuery(query)
}

// Shared breakpoint used across the shell and pages.
export const isMobile = new MediaQuery('max-width: 767px')
