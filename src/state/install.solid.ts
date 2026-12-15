// Install-prompt capture for the "real app" story (Task 25) — Solid 2.0 port
// of legacy `lib/install.ts` (same module contract, shared by the install
// banner / PWA surface and the Settings App card).
//
// Chrome/Edge/Android fire `beforeinstallprompt` once per page load; we hold
// that event so BOTH the install banner (pwa.svelte) and the Settings App card
// can offer a one-click native-style install. iOS Safari never fires it —
// there the install path is Share → Add to Home Screen, so the hook reports
// platform 'ios' with canInstall=true but canPrompt=false and the UI shows
// guidance instead of a button.

import { createRoot, createStore } from 'solid-js'

type BIPEvent = Event & {
        prompt: () => Promise<void>
        userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallPlatform = 'ios' | 'android' | 'desktop'

// Module-level store state — every useInstall() consumer reads the same
// signals and re-renders when they flip.
// PORT-NOTE (Solid 2.0-rc): store writes must run UNOWNED (the
// REACTIVE_WRITE_IN_OWNED_SCOPE guard fires even inside createRoot, and
// stores do not honor the `ownedWrite` signal option). The boot write below
// sits at module top level — unowned — and the listener callbacks are event
// driven (also unowned). Only the listeners' LIFETIMES are rooted.
const [install, setInstall] = createStore({
        standalone: false,
        canPrompt: false,
        platform: 'desktop' as InstallPlatform,
})

let deferred: BIPEvent | null = null

function computeStandalone(): boolean {
        return (
                window.matchMedia('(display-mode: standalone)').matches ||
                (window.navigator as unknown as { standalone?: boolean }).standalone === true
        )
}

function detectPlatform(): InstallPlatform {
        if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios'
        if (/Android/.test(navigator.userAgent)) return 'android'
        return 'desktop'
}

if (typeof window !== 'undefined') {
        // PORT-NOTE (Solid 2.0-rc): the boot write runs at module top level
        // (UNOWNED — the owned-write guard fires even inside createRoot, and
        // stores do not honor the signal `ownedWrite` option). Only the
        // listeners' LIFETIMES are rooted below; their callbacks are event
        // driven, which is unowned by definition.
        setInstall((s) => {
                s.standalone = computeStandalone()
                s.platform = detectPlatform()
        })
        createRoot(() => {
                window.addEventListener('beforeinstallprompt', (e) => {
                        const ev = e as BIPEvent
                        e.preventDefault()
                        // Only trust real events (synthetic test events carry no prompt()).
                        if (typeof ev.prompt === 'function') {
                                deferred = ev
                                setInstall((s) => {
                                        s.canPrompt = true
                                })
                        }
                })
                window.addEventListener('appinstalled', () => {
                        deferred = null
                        setInstall((s) => {
                                s.canPrompt = false
                                s.standalone = true
                        })
                })
                window.matchMedia('(display-mode: standalone)').addEventListener?.('change', (e) => {
                        setInstall((s) => {
                                s.standalone = e.matches
                        })
                })
        })
}

export const INSTALL_DISMISS_KEY = 'delta-install-dismissed'

// Compat helper — same shape as the legacy useInstall() hook. Getters keep the
// reads lazy so template references stay reactive.
export function useInstall() {
        return {
                get platform() {
                        return install.platform
                },
                get installed() {
                        return install.standalone
                },
                // A real browser install prompt is waiting.
                get canPrompt() {
                        return install.canPrompt
                },
                // The app can be installed at all (prompt waiting, or iOS guidance path).
                get canInstall() {
                        return !install.standalone && (install.canPrompt || install.platform === 'ios')
                },
                install: async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
                        if (!deferred) return 'unavailable'
                        const d = deferred
                        try {
                                await d.prompt()
                                const res = await d.userChoice
                                if (res.outcome === 'accepted') {
                                        setInstall((s) => {
                                                s.standalone = true
                                        })
                                }
                                return res.outcome
                        } finally {
                                deferred = null
                                setInstall((s) => {
                                        s.canPrompt = false
                                })
                        }
                },
        }
}
