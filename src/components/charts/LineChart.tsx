import { createMemo, createSignal, For, onSettled, Show } from 'solid-js'
import { monotonePath, niceTicks, fmtTick } from './_geom'

type Row = Record<string, any>

interface LineChartProps {
  data: Row[]
  xKey?: string
  yKey?: string
  suffix?: string
  yDomain?: [number, number] | null // recharts YAxis domain={[0, 100]}
  stroke?: string
  strokeWidth?: number
  dotR?: number
  activeDotR?: number
  xTickInterval?: number
}

export default function LineChart(props: LineChartProps) {
  // PORT-NOTE: props are read reactively (`props.x ?? default`) instead of
  // destructured — in Solid 2, destructuring at setup is static, while
  // Svelte's `$props()` destructure stayed reactive. Defaults are identical.

  // Same effective plot geometry as the legacy recharts layout.
  const PAD_L = 36
  const PAD_R = 10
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
  const vals = createMemo(() => props.data.map((d) => Number(d[props.yKey ?? 'score'] ?? 0)))
  const ticks = createMemo(() => {
    const yDomain = props.yDomain
    return yDomain
      ? Array.from({ length: 5 }, (_, i) => yDomain[0] + ((yDomain[1] - yDomain[0]) * i) / 4)
      : niceTicks(Math.max(...vals(), 0))
  })
  const yMin = createMemo(() => ticks()[0]!)
  const yMax = createMemo(() => ticks()[ticks().length - 1] || 1)
  const plotW = createMemo(() => Math.max(10, w() - PAD_L - PAD_R))
  const plotH = createMemo(() => Math.max(10, h() - PAD_T - PAD_B))
  const bandW = createMemo(() => plotW() / Math.max(1, n()))
  const yOf = (v: number) => PAD_T + plotH() - ((v - yMin()) / (yMax() - yMin())) * plotH()
  const pts = createMemo(() => vals().map((v, i) => ({ x: PAD_L + (i + 0.5) * bandW(), y: yOf(v) })))
  const linePath = createMemo(() => monotonePath(pts()))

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
          aria-label={`line chart of ${props.yKey ?? 'score'}`}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={onLeave}
        >
          {/* CartesianGrid vertical={false} */}
          <For each={ticks()}>
            {(t) => <line x1={PAD_L} x2={w() - PAD_R} y1={yOf(t)} y2={yOf(t)} stroke="rgba(255,255,255,0.05)" stroke-dasharray="3 3"></line>}
          </For>

          {/* YAxis */}
          <For each={ticks()}>
            {(t) => (
              <text x={PAD_L - 8} y={yOf(t) + 3.5} text-anchor="end" font-size="10" fill="rgba(255,255,255,0.4)">
                {fmtTick(t)}
              </text>
            )}
          </For>

          {/* XAxis */}
          <For each={props.data}>
            {(row, i) => (
              <Show when={i() % ((props.xTickInterval ?? 0) + 1) === 0}>
                <text x={pts()[i()]!.x} y={PAD_T + plotH() + 14} text-anchor="middle" font-size="10" fill="rgba(255,255,255,0.4)">
                  {String(row[props.xKey ?? 't'] ?? '')}
                </text>
              </Show>
            )}
          </For>

          {/* default tooltip cursor */}
          <Show when={hover() >= 0 && pts()[hover()]}>
            <line x1={pts()[hover()]!.x} y1={PAD_T} x2={pts()[hover()]!.x} y2={PAD_T + plotH()} stroke="rgba(255,255,255,0.18)"></line>
          </Show>

          {/* Line type="monotone" + dots */}
          <Show when={linePath()}>
            <path d={linePath()} fill="none" stroke={props.stroke ?? 'oklch(0.72 0 0)'} stroke-width={props.strokeWidth ?? 2.5} stroke-linecap="round" stroke-linejoin="round"></path>
          </Show>
          <For each={pts()}>
            {(p) => <circle cx={p.x} cy={p.y} r={props.dotR ?? 3} fill={props.stroke ?? 'oklch(0.72 0 0)'}></circle>}
          </For>
          <Show when={hover() >= 0 && pts()[hover()]}>
            <circle cx={pts()[hover()]!.x} cy={pts()[hover()]!.y} r={props.activeDotR ?? 5} fill={props.stroke ?? 'oklch(0.72 0 0)'}></circle>
          </Show>
        </svg>

        {/* Tooltip (legacy ChartTip) */}
        <Show when={hover() >= 0 && pts()[hover()] && props.data[hover()]}>
          <div
            class="pointer-events-none absolute z-50 glass-strong rounded-lg px-3 py-2 text-xs elev-2 whitespace-nowrap"
            style={`left: ${pts()[hover()]!.x}px; top: ${pts()[hover()]!.y}px; transform: translate(-50%, -120%)`}
          >
            <p class="text-muted-foreground">{String(props.data[hover()]![props.xKey ?? 't'] ?? '')}</p>
            <p class="font-medium tabular">{vals()[hover()]}{props.suffix ?? '%'}</p>
          </div>
        </Show>
      </Show>
    </div>
  )
}
