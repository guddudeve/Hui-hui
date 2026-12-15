// ---------------------------------------------------------------------------
// Install Delta banner — the bridge from "website" to "app like YouTube".
// Ported verbatim from src/lib/_legacy/install-banner.svelte (chrome rebuild,
// Phase A). Appears once, ~4s after load, only when the platform can install,
// and never again once dismissed (persisted) or once the app runs standalone.
// ---------------------------------------------------------------------------
import { createEffect, createSignal, onSettled, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { toast } from '@/lib/toast'
import { Triangle, Download, Share, X } from '@/components/icons'
import { cn } from '@/lib/utils'
import { INSTALL_DISMISS_KEY, useInstall } from '@/state/install.solid'

export default function InstallBanner(): JSX.Element {
        const inst = useInstall()
        const [dismissed, setDismissed] = createSignal(true) // hidden until client effect reads storage — no hydration flash
        const [visible, setVisible] = createSignal(false)
        const [mini, setMini] = createSignal(false)
        const [busy, setBusy] = createSignal(false)

        onSettled(() => {
                try {
                        setDismissed(localStorage.getItem(INSTALL_DISMISS_KEY) === '1')
                } catch {
                        /* private mode — treat as not dismissed */
                }
        })

        createEffect(
                () => ({ dismissed: dismissed(), installed: inst.installed, canInstall: inst.canInstall }),
                (state) => {
                        if (state.dismissed || state.installed || !state.canInstall) return
                        const t = setTimeout(() => setVisible(true), 4000)
                        return () => clearTimeout(t)
                },
        )

        // The banner floats over dashboard widgets, so it must NOT squat there all
        // session: after 20s unattended it collapses to a 44px launcher chip (same
        // docked corner, ~4× less covered content). Expanding restarts the timer.
        createEffect(
                () => ({ visible: visible(), mini: mini() }),
                (state) => {
                        if (!state.visible || state.mini) return
                        const t = setTimeout(() => setMini(true), 20000)
                        return () => clearTimeout(t)
                },
        )

        // Celebrate a successful install whatever path triggered it (browser banner,
        // Settings card, or the browser's own menu) — fire once per install.
        onSettled(() => {
                const onInstalled = () => {
                        setVisible(false)
                        // PORT-NOTE: svelte-sonner's toast.success maps to plain toast() —
                        // the ported toast module has one call shape, toast(msg, { description }).
                        toast('Delta installed', {
                                description: 'Find it on your home screen or taskbar — it opens in its own window, offline-ready.',
                        })
                }
                window.addEventListener('appinstalled', onInstalled)
                return () => window.removeEventListener('appinstalled', onInstalled)
        })

        function dismiss() {
                setVisible(false)
                setDismissed(true)
                try {
                        localStorage.setItem(INSTALL_DISMISS_KEY, '1')
                } catch {
                        /* ignore */
                }
        }

        async function onInstall() {
                setBusy(true)
                try {
                        const res = await inst.install()
                        if (res === 'dismissed') setVisible(false) // respect the choice, but ask again next visit
                        // 'accepted' → appinstalled listener takes over (toast + hide)
                } finally {
                        setBusy(false)
                }
        }

        // Dock position shared by the pill and the collapsed chip — just above the
        // desktop bottom strip (8 bezel + 10 gap + 44 strip = 62px) / mobile edge.
        const DOCK = 'fixed bottom-4 right-4 lg:bottom-[76px] lg:right-6 z-[70]'

        return (
                <Show when={visible()}>
                        <Show
                                when={mini()}
                                fallback={
                                        <Show
                                                when={inst.platform === 'ios'}
                                                fallback={
                                                        /* Desktop / Android — compact one-row pill: all the value (icon, title,
                                                                        promise, action) with a fraction of the old card's footprint, so it no
                                                                        longer blankets the gauge rail, heatmap stats or lecture titles. */
                                                        <div
                                                                role="dialog"
                                                                aria-label="Install Delta as an app"
                                                                class={`${DOCK} flex w-[calc(100vw-2rem)] max-w-[400px] items-center gap-3 rounded-2xl glass-strong border border-border p-3 pr-2.5 elev-2 animate-[fadeUp_0.3s_ease]`}
                                                        >
                                                                <span class="grid place-items-center size-9 rounded-xl bg-primary text-primary-foreground shrink-0">
                                                                        <Triangle class="size-4 fill-current" />
                                                                </span>
                                                                <div class="min-w-0 flex-1">
                                                                        <p class="text-[13px] font-medium leading-tight">Install Delta</p>
                                                                        <p class="text-[12px] text-muted-foreground mt-0.5 leading-snug">Own window · home screen · offline</p>
                                                                </div>
                                                                <button
                                                                        onClick={onInstall}
                                                                        disabled={busy()}
                                                                        class="shrink-0 flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3.5 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-50 disabled:pointer-events-none"
                                                                >
                                                                        <Download class="size-3.5" /> Install
                                                                </button>
                                                                <button
                                                                        onClick={dismiss}
                                                                        aria-label="Dismiss install suggestion"
                                                                        class="shrink-0 grid place-items-center size-8 rounded-full bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground transition-colors"
                                                                >
                                                                        <X class="size-3.5" />
                                                                </button>
                                                        </div>
                                                }
                                        >
                                                {/* iOS has no beforeinstallprompt — keep the roomy guidance card there. */}
                                                <div
                                                        role="dialog"
                                                        aria-label="Install Delta as an app"
                                                        class={`${DOCK} w-[calc(100vw-2rem)] max-w-sm rounded-2xl glass-strong border border-border p-4 elev-2 animate-[fadeUp_0.3s_ease]`}
                                                >
                                                        <button
                                                                onClick={dismiss}
                                                                aria-label="Dismiss install suggestion"
                                                                class="absolute right-2.5 top-2.5 grid place-items-center size-7 rounded-full bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground transition-colors"
                                                        >
                                                                <X class="size-3.5" />
                                                        </button>
                                                        <div class="flex items-start gap-3">
                                                                <span class="grid place-items-center size-10 rounded-xl bg-primary text-primary-foreground shrink-0">
                                                                        <Triangle class="size-5 fill-current" />
                                                                </span>
                                                                <div class="min-w-0 pr-4">
                                                                        <p class="text-sm font-medium">Install Delta</p>
                                                                        <p class="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                                                                                Tap the <Share class="inline size-3 -translate-y-px" /> Share icon, then <span class="text-foreground">Add to Home Screen</span> — Delta opens full-screen,
                                                                                just like a native app.
                                                                        </p>
                                                                </div>
                                                        </div>
                                                </div>
                                        </Show>
                                }
                        >
                                <button
                                        onClick={() => setMini(false)}
                                        aria-label="Show the Install Delta option"
                                        title="Install Delta as an app"
                                        class={cn(
                                                DOCK,
                                                'grid place-items-center size-11 rounded-full glass-strong border border-border text-foreground/90 elev-2',
                                                'transition-transform hover:scale-105 active:scale-95 animate-[fadeUp_0.3s_ease]'
                                        )}
                                >
                                        <Download class="size-[18px]" aria-hidden="true" />
                                </button>
                        </Show>
                </Show>
        )
}
