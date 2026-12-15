// Frontend-only snapshot slots. The slot semantics the Settings UI expects:
// named slots plus the reserved "auto" (machine-written daily backup) and
// "default" (installer-era main slot) keys, with sizes and timestamps surfaced
// through listSlots(). Everything lives in namespaced localStorage keys —
// zero network, and the only failure mode is browser storage being full/blocked.

export interface CloudSlot {
  slot: string
  bytes: number
  updatedAt: string
}

const PREFIX = 'delta.cloud.slot.'

/** Defensive key building — the settings UI pre-sanitizes names (whitespace →
 *  '-', ≤40 chars) but this module never trusts its callers. */
function slotKey(slot: string): string {
  const safe = slot.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40)
  return PREFIX + (safe || 'default')
}

/** Write a full-snapshot payload into a slot. Returns false when the browser
 *  refuses the write (quota exceeded or storage blocked) — callers toast. */
export function saveSlot(slot: string, payload: string): boolean {
  try {
    localStorage.setItem(
      slotKey(slot),
      JSON.stringify({ payload, updatedAt: new Date().toISOString() }),
    )
    return true
  } catch {
    return false
  }
}

/** Slot index for the settings list — reserved slots pinned first
 *  ("default" → "auto"), then named slots newest-first. */
export function listSlots(): CloudSlot[] {
  const out: CloudSlot[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key === null || !key.startsWith(PREFIX)) continue
    const raw = localStorage.getItem(key)
    if (raw === null) continue
    let updatedAt = ''
    try {
      const parsed = JSON.parse(raw) as { updatedAt?: unknown }
      if (typeof parsed?.updatedAt === 'string') updatedAt = parsed.updatedAt
    } catch {
      // legacy raw payload — fall through with an empty timestamp
    }
    out.push({
      slot: key.slice(PREFIX.length),
      bytes: raw.length,
      updatedAt: updatedAt || new Date(0).toISOString(),
    })
  }
  const rank = (s: CloudSlot) => (s.slot === 'default' ? 0 : s.slot === 'auto' ? 1 : 2)
  return out.sort(
    (a, b) => rank(a) - rank(b) || (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0),
  )
}

/** Read a slot's payload. `exists: false` for missing slots; legacy entries
 *  stored without the envelope still read back as the raw payload. */
export function readSlot(slot: string): { exists: boolean; payload: string } {
  const raw = localStorage.getItem(slotKey(slot))
  if (raw === null) return { exists: false, payload: '' }
  try {
    const parsed = JSON.parse(raw) as { payload?: unknown }
    if (typeof parsed?.payload === 'string') return { exists: true, payload: parsed.payload }
  } catch {
    // not envelope JSON — treat the raw value as the payload
  }
  return { exists: true, payload: raw }
}

/** Remove a slot. Local app data is untouched — only the snapshot copy goes. */
export function deleteSlot(slot: string): void {
  try {
    localStorage.removeItem(slotKey(slot))
  } catch {
    // storage blocked — nothing to clean up client-side
  }
}
