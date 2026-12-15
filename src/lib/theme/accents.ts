// ============================================================================
// ACCENT TINT CATALOG — user-selectable signal hue (master-spec §14
// "customization", resolution order core → user).
// ----------------------------------------------------------------------------
// Delta's design language is deliberately monochrome: white is THE accent and
// semantics differentiate by lightness, never hue. Customization therefore
// arrives as an OPT-IN tint layer: the core default ("mono") is byte-for-byte
// identical to the historical white theme, and choosing a hue re-colors a
// bounded set of signal surfaces (active nav pill, checked toggles, keyboard
// focus ring, washes) through the four CSS variables declared in app.css.
//
// The catalog is the single source of truth shared by:
//   - the store (`accent: AccentId` + `setAccent`) — persistence & backup
//   - +layout.svelte — projects the id onto <html data-tint="…">
//   - Settings → Appearance — the swatch picker
//   - tests — catalog shape assertions
//
// No indigo/blue presets by design policy; hues chosen to stay legible as
// signal-on-dark at the same lightness as the mono white they replace.
// ============================================================================

export const ACCENTS = [
	{ id: 'mono', label: 'Mono', hint: 'No tint — the pure monochrome theme', swatch: 'oklch(1 0 0)' },
	{ id: 'amber', label: 'Amber', hint: 'Warm signal for highlights and focus', swatch: 'oklch(0.86 0.13 85)' },
	{ id: 'rose', label: 'Rose', hint: 'Soft warm-pink signal', swatch: 'oklch(0.83 0.14 15)' },
	{ id: 'emerald', label: 'Emerald', hint: 'Cool green signal', swatch: 'oklch(0.82 0.12 155)' },
	{ id: 'violet', label: 'Violet', hint: 'Cool violet signal', swatch: 'oklch(0.67 0.18 274)' },
] as const

export type AccentId = (typeof ACCENTS)[number]['id']

/** Core default — resolution order starts here, user override wins after. */
export const DEFAULT_ACCENT: AccentId = 'mono'

export function isAccentId(v: unknown): v is AccentId {
	return ACCENTS.some((a) => a.id === v)
}

/** Narrow an untrusted (persisted/backup) value into an AccentId. */
export function coerceAccent(v: unknown): AccentId {
	return isAccentId(v) ? v : DEFAULT_ACCENT
}
