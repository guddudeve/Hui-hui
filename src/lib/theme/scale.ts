// UI SCALE — manual interface zoom, 1% to 100% (Settings → Appearance).
// 100 = original size. Smaller values shrink every unit (rem, px, charts,
// text) together through the --ui-scale CSS variable set by the app layout.

export const MIN_UI_SCALE = 1
export const MAX_UI_SCALE = 100
export const DEFAULT_UI_SCALE = 90

export function clampUiScale(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_UI_SCALE
  return Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, Math.round(v)))
}

/** Narrow an untrusted (persisted/backup) value into a 1–100 scale value. */
export function coerceUiScale(v: unknown): number {
  if (typeof v === 'number') return clampUiScale(v)
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    if (Number.isFinite(n)) return clampUiScale(n)
  }
  return DEFAULT_UI_SCALE
}
