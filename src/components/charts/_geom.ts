// Tiny geometry helpers shared by the SVG chart kit (the recharts replacement).
// Pure math — no framework code, so every chart component stays a thin template.
//
// PORT-NOTE: non-null assertions below (`!`) satisfy the port's
// `noUncheckedIndexedAccess` strictness; every index is guarded by the
// surrounding loop bounds exactly as in the original math.

export interface Pt {
        x: number
        y: number
}

// recharts-style "nice" y ticks: `steps` equal intervals up to a rounded
// ceiling (domain [0, auto] behaves the same way for small series data).
export function niceTicks(max: number, steps = 4): number[] {
        if (!(max > 0)) return Array.from({ length: steps + 1 }, (_, i) => i)
        const rough = max / steps
        const pow = Math.pow(10, Math.floor(Math.log10(rough)))
        const frac = rough / pow
        const step = (frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 5 ? 5 : 10) * pow
        const top = Math.ceil(max / step) * step
        return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
}

export function fmtTick(v: number): string {
        return Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10)
}

// d3 curveMonotoneX — cubic bezier through every point, no overshoot beyond
// the data (the recharts `type="monotone"` curve).
export function monotonePath(pts: Pt[]): string {
        const n = pts.length
        if (n === 0) return ''
        if (n === 1) return `M ${pts[0]!.x} ${pts[0]!.y}`
        const dx: number[] = []
        const slope: number[] = []
        for (let i = 0; i < n - 1; i++) {
                dx[i] = pts[i + 1]!.x - pts[i]!.x
                slope[i] = (pts[i + 1]!.y - pts[i]!.y) / (dx[i]! || 1)
        }
        const t: number[] = [slope[0]!]
        for (let i = 1; i < n - 1; i++) {
                if (slope[i - 1]! * slope[i]! <= 0) {
                        t[i] = 0
                } else {
                        const common = dx[i - 1]! + dx[i]!
                        t[i] = (3 * common) / ((common + dx[i]!) / slope[i - 1]! + (common + dx[i - 1]!) / slope[i]!)
                }
        }
        t[n - 1] = slope[n - 2]!
        let d = `M ${pts[0]!.x.toFixed(2)} ${pts[0]!.y.toFixed(2)}`
        for (let i = 0; i < n - 1; i++) {
                const cx1 = pts[i]!.x + dx[i]! / 3
                const cy1 = pts[i]!.y + (t[i]! * dx[i]!) / 3
                const cx2 = pts[i + 1]!.x - dx[i]! / 3
                const cy2 = pts[i + 1]!.y - (t[i + 1]! * dx[i]!) / 3
                d += ` C ${cx1.toFixed(2)} ${cy1.toFixed(2)}, ${cx2.toFixed(2)} ${cy2.toFixed(2)}, ${pts[i + 1]!.x.toFixed(2)} ${pts[i + 1]!.y.toFixed(2)}`
        }
        return d
}

export function polarPt(cx: number, cy: number, r: number, angleDeg: number): Pt {
        const a = (angleDeg * Math.PI) / 180
        return { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) }
}

// SVG arc path from angle a0 to a1 (degrees, math convention — 0 at 3
// o'clock, CCW positive). a1 < a0 sweeps clockwise on screen (recharts polar
// direction). Full circles are drawn as two half arcs (a lone `A` to the same
// point would collapse).
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
        const sweep = Math.abs(a0 - a1)
        if (sweep >= 359.999) {
                return `M ${(cx - r).toFixed(2)} ${cy.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 1 ${(cx + r).toFixed(2)} ${cy.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 1 ${(cx - r).toFixed(2)} ${cy.toFixed(2)}`
        }
        if (sweep < 0.01) return ''
        const p0 = polarPt(cx, cy, r, a0)
        const p1 = polarPt(cx, cy, r, a1)
        const large = sweep > 180 ? 1 : 0
        const dir = a1 < a0 ? 1 : 0
        return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${large} ${dir} ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`
}

// Bar with rounded TOP corners only (recharts radius={[r, r, 0, 0]}).
export function topRoundedBar(x: number, y: number, w: number, h: number, r: number): string {
        const rr = Math.max(0, Math.min(r, w / 2, h))
        return [
                `M ${x.toFixed(2)} ${(y + h).toFixed(2)}`,
                `L ${x.toFixed(2)} ${(y + rr).toFixed(2)}`,
                `Q ${x.toFixed(2)} ${y.toFixed(2)} ${(x + rr).toFixed(2)} ${y.toFixed(2)}`,
                `L ${(x + w - rr).toFixed(2)} ${y.toFixed(2)}`,
                `Q ${(x + w).toFixed(2)} ${y.toFixed(2)} ${(x + w).toFixed(2)} ${(y + rr).toFixed(2)}`,
                `L ${(x + w).toFixed(2)} ${(y + h).toFixed(2)}`,
                'Z',
        ].join(' ')
}
