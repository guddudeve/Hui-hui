// Command palette open/close state (master-spec §15).
// Deliberately NOT in the zustand store: the palette is transient shell UI
// (spec §12 separates "temporary UI state" from app state) — a signal module
// keeps it reactive for chrome components without persisting or polluting
// the domain store.

import { createStore } from 'solid-js'
import { deltaBus } from '@/platform/core/event-bus'

// PORT-NOTE: the runes object `$state({ open: false })` became a module-scope
// Solid store with the SAME public surface (`palette.open`, same functions).
// PORT-NOTE (Solid 2.0-rc): palette writes are event-handler driven
// (unowned) — no owned-write accommodation needed.
const [palette, setPalette] = createStore({ open: false })

export { palette }

export type PaletteSource = 'shortcut' | 'topbar' | 'action'

export function openPalette(source: PaletteSource): void {
        setPalette((p) => {
                p.open = true
        })
        deltaBus.emit('palette:open', { source })
}

export function closePalette(): void {
        setPalette((p) => {
                p.open = false
        })
}

export function togglePalette(source: PaletteSource): void {
        if (palette.open) closePalette()
        else openPalette(source)
}
