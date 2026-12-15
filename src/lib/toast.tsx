import { createSignal, For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { Portal } from '@solidjs/web'

/**
 * Minimal toast system — the port of the `svelte-sonner` surface the original
 * app used (`toast(msg, { description })` + `<Toaster position="bottom-right" />`).
 * Dark monochrome styling matches the original toastOptions exactly
 * (oklch surfaces, hairline border, 14px radius, 13px text).
 *
 * Solid 2.0: module-scope signal store is deliberate — toasts are app-wide
 * singleton state (client-only SPA), same as the original sonner instance.
 */

export interface ToastOptions {
  description?: string
  duration?: number
}

export interface ToastItem {
  id: number
  message: string
  description?: string
}

const [toasts, setToasts] = createSignal<ToastItem[]>([], { ownedWrite: true })
let nextId = 1
const DEFAULT_DURATION = 4000

export function toast(message: string, options: ToastOptions = {}): number {
  const id = nextId++
  setToasts((list) => [...list, { id, message, description: options.description }])
  const duration = options.duration ?? DEFAULT_DURATION
  if (duration > 0) {
    setTimeout(() => dismissToast(id), duration)
  }
  return id
}

export function dismissToast(id: number): void {
  setToasts((list) => list.filter((t) => t.id !== id))
}

/** The mount point — render once, at the root (AppLayout mounts it). */
export function Toaster(props: { position?: 'bottom-right' | 'top-center' }): JSX.Element {
  const position = () => props.position ?? 'bottom-right'
  return (
    <Portal mount={document.body}>
      <div
        class="fixed z-[9999] flex flex-col gap-2 pointer-events-none"
        style={{
          right: position() === 'bottom-right' ? '24px' : undefined,
          bottom: position() === 'bottom-right' ? '24px' : undefined,
          top: position() === 'top-center' ? '16px' : undefined,
          left: position() === 'top-center' ? '50%' : undefined,
          transform: position() === 'top-center' ? 'translateX(-50%)' : undefined,
        }}
        role="region"
        aria-label="Notifications"
      >
        <For each={toasts()}>
          {(t) => (
            <div
              class="pointer-events-auto animate-[fadeUp_0.2s_ease] max-w-sm rounded-[14px] px-4 py-3 shadow-lg"
              style={{
                background: 'oklch(0.16 0 0)',
                border: '1px solid oklch(1 0 0 / 0.14)',
                color: 'oklch(0.97 0 0)',
                'font-size': '13px',
              }}
            >
              <p class="font-medium leading-tight">{t.message}</p>
              {t.description !== undefined && (
                <p class="mt-0.5 text-[12px] opacity-70 leading-snug">{t.description}</p>
              )}
            </div>
          )}
        </For>
      </div>
    </Portal>
  )
}
