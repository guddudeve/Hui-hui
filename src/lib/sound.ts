// Lightweight Web Audio feedback for game-like interactions (quest claims,
// focus start, tab switches). Fails silently when AudioContext is unavailable
// or muted.

let ctx: AudioContext | null = null

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) {
    try {
      ctx = new Ctor()
    } catch {
      return null
    }
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {})
  }
  return ctx
}

function playTone(freq: number, startOffsetSec: number, durationSec: number, gainPeak = 0.045): void {
  const audio = getContext()
  if (!audio) return
  try {
    const now = audio.currentTime + startOffsetSec
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)
    osc.connect(gain)
    gain.connect(audio.destination)
    osc.start(now)
    osc.stop(now + durationSec + 0.02)
  } catch {
    // Audio playback may be blocked prior to user gesture; ignore safely.
  }
}

export function playQuestClaimChime(enabled: boolean): void {
  if (!enabled) return
  playTone(523.25, 0, 0.14, 0.05) // C5
  playTone(659.25, 0.07, 0.16, 0.05) // E5
  playTone(783.99, 0.14, 0.24, 0.055) // G5
}

export function playActionTick(enabled: boolean): void {
  if (!enabled) return
  playTone(440, 0, 0.06, 0.025)
}
