import { toast } from '@/lib/toast'
import { appStore } from '../../state/store'
import { saveSlot } from './local-cloud'

// Full-state serializer shared by file export and cloud saves (Task 10 dedupe).
// JSON.stringify drops the action functions, leaving a pure data snapshot that
// applyBackup can safely restore through its whitelist.
export function cloudSnapshotPayload(): string {
  const snapshot = appStore.getState() as unknown as Record<string, unknown>
  const data: Record<string, unknown> = {}
  Object.entries(snapshot).forEach(([k, v]) => {
    if (typeof v !== 'function') data[k] = v
  })
  return JSON.stringify(data)
}

// Daily auto backup (Task 11 → frontend-only): writes the reserved "auto" slot
// once per calendar day while the app is open. Called from app-shell on a 30 s
// tick and forced once when the user flips the toggle on in Settings. The slot
// lives in localStorage (local-cloud.ts), so the only failure mode is browser
// storage being full/blocked — retried on the next tick, never a nag.
let autoSaveBusy = false

export async function runAutoCloudSave(force = false): Promise<boolean> {
  const s = appStore.getState()
  if (!s.autoCloudSave) return false
  const today = new Date().toDateString()
  if (!force && s.lastAutoSaveAt && new Date(s.lastAutoSaveAt).toDateString() === today) return false
  if (autoSaveBusy) return false
  autoSaveBusy = true
  try {
    const ok = saveSlot('auto', cloudSnapshotPayload())
    if (!ok) throw new Error('storage refused')
    appStore.setState({ lastAutoSaveAt: new Date().toISOString() })
    toast('Daily backup complete', {
      description: 'Slot “auto” updated — your full progress is safe in this browser.',
    })
    return true
  } catch {
    return false // retried on the next tick; the settings chip reflects the last success
  } finally {
    autoSaveBusy = false
  }
}
