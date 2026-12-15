// Pwa — the monochrome offline pill ONLY. Ported from
// src/lib/_legacy/pwa.svelte (chrome rebuild, Phase A) with the service-worker
// registration and the online/offline connection toasts REMOVED: the root
// layout owns both now (double-registration and double-toasts otherwise).
// This component just mirrors the connection state visually.
import { createSignal, onSettled, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { WifiOff } from '@/components/icons'

export default function Pwa(): JSX.Element {
        // Lazily read the initial connection state so there is no setState-in-effect.
        const [offline, setOffline] = createSignal(typeof window !== 'undefined' && !navigator.onLine)

        onSettled(() => {
                const onOnline = () => setOffline(false)
                const onOffline = () => setOffline(true)
                window.addEventListener('online', onOnline)
                window.addEventListener('offline', onOffline)
                return () => {
                        window.removeEventListener('online', onOnline)
                        window.removeEventListener('offline', onOffline)
                }
        })

        return (
                <Show when={offline()}>
                        <div
                                role="status"
                                class="fixed left-1/2 top-[68px] z-[85] flex -translate-x-1/2 items-center gap-2 rounded-full glass-strong border border-border px-3.5 py-1.5 text-[12px] text-muted-foreground elev-2 animate-[fadeUp_0.25s_ease]"
                        >
                                <WifiOff class="size-3.5" />
                                Offline — browsing cached content
                        </div>
                </Show>
        )
}
