import { createMemo, createSignal, For, onSettled, Show } from 'solid-js'
import { monotonePath, niceTicks, fmtTick } from './_geom'

type Row = Record<string, any>

// Unique gradient ids per instance (recharts ids like "hoursFill" would
// collide if two charts ever share a page).
let uidCounter = 0

interface AreaChartProps {
  data: Row[]
  xKey?: string
  yKey?: string
  suffix?: string
  xTickInterval?: number // recharts XAxis interval — show every (n+1)-th label
  stroke?: string
  strokeWidth?: number
}

export default function AreaChart(props: AreaChartProps) {
  // PORT-NOTE: props are read reactively (`props.x ?? default`) instead of
  // destructured — in Solid 2, destructuring at setup is static, while
  // Svelte's `$props()` destructure stayed reactive. Defaults are identical.
  const fillId = `area-fill-${++uidCounter}`

  // Plot geometry — mirrors the recharts layout the legacy page used:
  // margin {top:4, right:4, left:-24, bottom:0} + YAxis width 60, XAxis height 30.
  const PAD_L = 36
  const PAD_R = 8
  const PAD_T = 6
  const PAD_B = 26

  // ResponsiveContainer stand-in: measure the wrapper, redraw at that size.
  // (bind:clientWidth/bind:clientHeight → ref + ResizeObserver)
  let wrap: HTMLDivElement | undefined
  const [w, setW] = createSignal(0)
  const [h, setH] = createSignal(0)
  const [hover, setHover] = createSignal(-1)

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

  const n = createMemo(() => props.data.length)
  const vals = createMemo(() => props.data.map((d) => Number(d[props.yKey ?? 'hours'] ?? 0)))
  const ticks = createMemo(() => niceTicks(Math.max(...vals(), 0)))
  const yMax = createMemo(() => ticks()[ticks().length - 1] || 1)
  const plotW = createMemo(() => Math.max(10, w() - PAD_L - PAD_R))
  const plotH = createMemo(() => Math.max(10, h() - PAD_T - PAD_B))
  const bandW = createMemo(() => plotW() / Math.max(1, n()))
  const yOf = (v: number) => PAD_T + plotH() - (v / yMax()) * plotH()
  const pts = createMemo(() => vals().map((v, i) => ({ x: PAD_L + (i + 0.5) * bandW(), y: yOf(v) })))
  const linePath = createMemo(() => monotonePath(pts()))
  const areaPath = createMemo(() =>
    n() > 1
      ? `${linePath()} L ${pts()[n() - 1]!.x.toFixed(2)} ${(PAD_T + plotH()).toFixed(2)} L ${pts()[0]!.x.toFixed(2)} ${(PAD_T + plotH()).toFixed(2)} Z`
      : '',
  )

  function onMove(e: PointerEvent) {
    if (!n()) return
    const rect = (e.currentTarget as SVGElement).getBoundingClientRect()
    const idx = Math.floor((e.clientX - rect.left - PAD_L) / bandW())
    setHover(idx >= 0 && idx < n() ? idx : -1)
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
          aria-label={`area chart of ${props.yKey ?? 'hours'}`}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={onLeave}
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="oklch(1 0 0)" stop-opacity="0.35"></stop>
              <stop offset="100%" stop-color="oklch(1 0 0)" stop-opacity="0"></stop>
            </linearGradient>
          </defs>

          {/* CartesianGrid vertical={false} — dashed horizontal hairlines */}
          <For each={ticks()}>
            {(t) => <line x1={PAD_L} x2={w() - PAD_R} y1={yOf(t)} y2={yOf(t)} stroke="rgba(255,255,255,0.05)" stroke-dasharray="3 3"></line>}
          </For>

          {/* YAxis ticks (axisLine/tickLine off) */}
          <For each={ticks()}>
            {(t) => (
              <text x={PAD_L - 8} y={yOf(t) + 3.5} text-anchor="end" font-size="10" fill="rgba(255,255,255,0.4)">
                {fmtTick(t)}
              </text>
            )}
          </For>

          {/* XAxis ticks */}
          <For each={props.data}>
            {(row, i) => (
              <Show when={i() % ((props.xTickInterval ?? 0) + 1) === 0}>
                <text x={pts()[i()]!.x} y={PAD_T + plotH() + 14} text-anchor="middle" font-size="10" fill="rgba(255,255,255,0.4)">
                  {String(row[props.xKey ?? 'day'] ?? '')}
                </text>
              </Show>
            )}
          </For>

          {/* default tooltip cursor: vertical hairline at the hovered band */}
          <Show when={hover() >= 0 && pts()[hover()]}>
            <line x1={pts()[hover()]!.x} y1={PAD_T} x2={pts()[hover()]!.x} y2={PAD_T + plotH()} stroke="rgba(255,255,255,0.18)"></line>
          </Show>

          {/* Area type="monotone" */}
          <Show when={areaPath()}>
            <path d={areaPath()} fill={`url(#${fillId})`}></path>
          </Show>
          <Show when={linePath()}>
            <path d={linePath()} fill="none" stroke={props.stroke ?? 'oklch(1 0 0)'} stroke-width={props.strokeWidth ?? 2} stroke-linecap="round" stroke-linejoin="round"></path>
          </Show>
        </svg>

        {/* Tooltip (glass-strong card, like the legacy ChartTip) */}
        <Show when={hover() >= 0 && pts()[hover()] && props.data[hover()]}>
          <div
            class="pointer-events-none absolute z-50 glass-strong rounded-lg px-3 py-2 text-xs elev-2 whitespace-nowrap"
            style={`left: ${pts()[hover()]!.x}px; top: ${pts()[hover()]!.y}px; transform: translate(-50%, -120%)`}
          >
            <p class="text-muted-foreground">{String(props.data[hover()]![props.xKey ?? 'day'] ?? '')}</p>
            <p class="font-medium tabular">{vals()[hover()]}{props.suffix ?? 'h'}</p>
          </div>
        </Show>
      </Show>
    </div>
  )
}
