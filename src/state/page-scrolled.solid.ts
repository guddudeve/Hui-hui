// Shared "the page has been scrolled past its header" signal.
//
// AppShell owns the single scroll listener (capture phase on <main>) and
// publishes here. Any page chrome that should morph in sync — playground's
// sticky toolbar, future sub-headers — reads `pageScrolled.value` instead of
// running its own listener. One listener, one truth, every header bends
// together. Reading `.value` in a template / effect is tracked.

import { createSignal, untrack } from 'solid-js'

// PORT-NOTE (Solid 2.0-rc): writes arrive from scroll events and the
// layout's scroll-hub effect apply — intentional owned writes.
const [scrolled, setScrolled] = createSignal(false, { ownedWrite: true })

// Getter object keeps the original `.value` read contract (tracked).
export const pageScrolled = {
        get value(): boolean {
                return scrolled()
        },
}

export function setPageScrolled(v: boolean) {
        // PORT-NOTE (Solid 2.0-rc diagnostics): the comparison read happens in
        // scroll handlers / effect applies — a deliberate one-time snapshot.
        // untrack marks the intent so STRICT_READ_UNTRACKED stays silent.
        if (untrack(() => pageScrolled.value) === v) return
        setScrolled(v)
}
