// Shared math + formatting helpers for the Task-34 analytics widgets — a
// direct port of the module-level helpers in legacy pages/widget-content.tsx.
import type { HeatCell } from '@/data/content/content-types'

// Delta tones — muted enough to sit inside the black/white identity.
export const GOOD = 'oklch(0.74 0.13 155)'
export const BAD = 'oklch(0.68 0.16 25)'

// Relative change as an integer percent — null when the previous window has
// no data (nothing honest to compare against).
export function pctDelta(cur: number, prev: number): number | null {
        if (prev <= 0) return null
        return Math.round(((cur - prev) / prev) * 100)
}

// Heatmap tail as dated points (oldest → today) — hero chart fuel.
export function windowCells(heatmap: HeatCell[], days: number) {
        return heatmap.slice(-days).map((c) => ({ date: c.date, minutes: Math.max(0, c.minutes) }))
}

// Catmull-Rom → cubic bezier: the reference's smooth curve, no libraries.
export function smoothPath(pts: { x: number; y: number }[]): string {
        // Index assertions are loop-bound-safe: the early return covers < 2 points.
        if (pts.length < 2) return pts.length === 1 ? `M ${pts[0]!.x} ${pts[0]!.y}` : ''
        let d = `M ${pts[0]!.x.toFixed(2)} ${pts[0]!.y.toFixed(2)}`
        for (let i = 0; i < pts.length - 1; i++) {
                const p0 = pts[Math.max(0, i - 1)]!
                const p1 = pts[i]!
                const p2 = pts[i + 1]!
                const p3 = pts[Math.min(pts.length - 1, i + 2)]!
                const c1x = p1.x + (p2.x - p0.x) / 6
                const c1y = p1.y + (p2.y - p0.y) / 6
                const c2x = p2.x - (p3.x - p1.x) / 6
                const c2y = p2.y - (p3.y - p1.y) / 6
                d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
        }
        return d
}

export function dayShort(iso: string): string {
        const d = new Date(iso + 'T00:00:00')
        return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function dayLong(iso: string): string {
        const d = new Date(iso + 'T00:00:00')
        return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

// Shared month-window math for the right-rail widgets.
export function monthStats(heatmap: HeatCell[], goalHours: number) {
        const month = heatmap.slice(-30)
        const minutes = month.reduce((a, c) => a + Math.max(0, c.minutes), 0)
        const hours = Math.round((minutes / 60) * 10) / 10
        const target = Math.max(1, Math.round(goalHours * 30))
        return { month, hours, target, pct: Math.min(1, hours / target) }
}
