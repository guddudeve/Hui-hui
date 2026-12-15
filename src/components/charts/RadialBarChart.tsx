import { createMemo, createSignal, For, onSettled, Show } from 'solid-js'
import { arcPath } from './_geom'

type Row = Record<string, any>

interface RadialBarChartProps {
  data: Row[]
  dataKey?: string
  nameKey?: string
  suffix?: string
  innerRadius?: string // recharts innerRadius="30%" of the outer radius
  startAngle?: number
  endAngle?: number // full circle, clockwise from 12 o'clock
  domain?: [number, number] // PolarAngleAxis type="number" domain={[0, 100]}
  background?: string // RadialBar background fill
}

export default function RadialBarChart(props: RadialBarChartProps) {
  // PORT-NOTE: props are read reactively (`props.x ?? default`) instead of
  // destructured — in Solid 2, destructuring at setup is static, while
  // Svelte's `$props()` destructure stayed reactive. Defaults are identical.

  // ResponsiveContainer stand-in: measure the wrapper, redraw at that size.
  // (bind:clientWidth/bind:clientHeight → ref + ResizeObserver)
  let wrap: HTMLDivElement | undefined
  const [w, setW] = createSignal(0)
  const [h, setH] = createSignal(0)
  const [hover, setHover] = createSignal(-1)
  const [hx, setHx] = createSignal(0)
  const [hy, setHy] = createSignal(0)

  onSettled(() => {
    const el = wrap
    if (!el) return
    const measure = () => {
      setW(el.clientWidth)
      setH(el.clientHeight)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  })

  const cx = createMemo(() => w() / 2)
  const cy = createMemo(() => h() / 2)
  const outerR = createMemo(() => Math.max(10, Math.min(w(), h()) / 2))
  const innerR = createMemo(() => Math.max(0, (outerR() * parseFloat(props.innerRadius ?? '30%')) / 100))
  const band = createMemo(() => (outerR() - innerR()) / Math.max(1, props.data.length))
  const barW = createMemo(() => band() * 0.75)
  const span = createMemo(() => (props.startAngle ?? 90) - (props.endAngle ?? -270))

  // data[0] renders as the OUTERMOST ring (recharts draws radial bars
  // outside-in); each arc sweeps clockwise from startAngle by value share.
  const bars = createMemo(() => {
    const domain: [number, number] = props.domain ?? [0, 100]
    return props.data.map((d, i) => {
      const r = outerR() - band() * (i + 0.5)
      const v = Math.max(domain[0], Math.min(domain[1], Number(d[props.dataKey ?? 'value'] ?? 0)))
      const end = (props.startAngle ?? 90) - (span() * (v - domain[0])) / (domain[1] - domain[0])
      return { i, d, r, v, end, dPath: arcPath(cx(), cy(), r, props.startAngle ?? 90, end) }
    })
  })

  function onMove(e: PointerEvent) {
    const data = props.data
    if (!data.length) return
    const domain: [number, number] = props.domain ?? [0, 100]
    const rect = (e.currentTarget as SVGElement).getBoundingClientRect()
    const px = e.clientX - rect.left
    const py = e.clientY - rect.top
    setHx(px)
    setHy(py)
    const r = Math.hypot(px - cx(), py - cy())
    if (r < innerR() - barW() / 2 || r > outerR() + barW() / 2) {
      setHover(-1)
      return
    }
    const idx = Math.min(data.length - 1, Math.max(0, Math.floor((outerR() - r) / band())))
    // clockwise offset from startAngle, 0..span
    const ang = (Math.atan2(-(py - cy()), px - cx()) * 180) / Math.PI
    let cw = ((props.startAngle ?? 90) - ang) % 360
    if (cw < 0) cw += 360
    const valAt = (cw / span()) * (domain[1] - domain[0]) + domain[0]
    const v = Number(data[idx]![props.dataKey ?? 'value'] ?? 0)
    setHover(valAt <= v ? idx : -1)
  }
  function onLeave() {
    setHover(-1)
  }

  return (
    <div ref={(el) => (wrap = el)} class="relative h-full w-full select-none">
      <Show when={w() > 0 && h() > 0}>
        <svg
          width={w()}
          height={h()}
          class="absolute inset-0 overflow-visible"
          role="img"
          aria-label={`radial bar chart of ${props.nameKey ?? 'subject'}`}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={onLeave}
        >
          {/* RadialBar background rings */}
          <For each={bars()}>
            {(b) => <circle cx={cx()} cy={cy()} r={b.r} fill="none" stroke={props.background ?? 'rgba(255,255,255,0.05)'} stroke-width={barW()}></circle>}
          </For>

          {/* RadialBar value arcs (rounded tips ≈ cornerRadius 8) */}
          <For each={bars()}>
            {(b) => (
              <Show when={b.dPath}>
                <path d={b.dPath} fill="none" stroke={b.d.fill ?? 'oklch(1 0 0)'} stroke-width={barW()} stroke-linecap="round"></path>
              </Show>
            )}
          </For>
        </svg>

        {/* Tooltip (legacy ChartTip with nameKey="subject") */}
        <Show when={hover() >= 0 && props.data[hover()]}>
          <div
            class="pointer-events-none absolute z-50 glass-strong rounded-lg px-3 py-2 text-xs elev-2 whitespace-nowrap"
            style={`left: ${hx()}px; top: ${hy()}px; transform: translate(-50%, -130%)`}
          >
            <p class="text-muted-foreground">{String(props.data[hover()]![props.nameKey ?? 'subject'] ?? '')}</p>
            <p class="font-medium tabular">{bars()[hover()]!.v}{props.suffix ?? '%'}</p>
          </div>
        </Show>
      </Show>
    </div>
  )
}
