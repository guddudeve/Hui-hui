import { createMemo, createSignal, For, onSettled, Show } from 'solid-js'
import { niceTicks, fmtTick, topRoundedBar } from './_geom'

type Row = Record<string, any>

interface BarChartProps {
  data: Row[]
  xKey?: string
  yKey?: string
  suffix?: string
  referenceLine?: number | null // ReferenceLine y={avg}, dashed
  maxBarSize?: number
  radius?: number // Bar radius={[5, 5, 0, 0]}
  fill?: string
  fillOpacity?: number
  tooltipLabel?: ((d: Row) => string) | null
  tooltipDetail?: ((d: Row) => string) | null
}

export default function BarChart(props: BarChartProps) {
  // PORT-NOTE: props are read reactively (`props.x ?? default`) instead of
  // destructured — in Solid 2, destructuring at setup is static, while
  // Svelte's `$props()` destructure stayed reactive. Defaults are identical.

  // Same effective plot geometry as the legacy recharts layout.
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
  const barW = createMemo(() => Math.min(props.maxBarSize ?? 42, bandW() * 0.8))
  const yOf = (v: number) => PAD_T + plotH() - (v / yMax()) * plotH()
  const bars = createMemo(() =>
    vals().map((v, i) => {
      const bh = Math.max(0, (v / yMax()) * plotH())
      return { i, x: PAD_L + (i + 0.5) * bandW() - barW() / 2, y: PAD_T + plotH() - bh, h: bh, v }
    }),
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
          aria-label={`bar chart of ${props.yKey ?? 'hours'}`}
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
              <text x={PAD_L + (i() + 0.5) * bandW()} y={PAD_T + plotH() + 14} text-anchor="middle" font-size="10" fill="rgba(255,255,255,0.4)">
                {String(row[props.xKey ?? 'label'] ?? '')}
              </text>
            )}
          </For>

          {/* Tooltip cursor: translucent band over the hovered category */}
          <Show when={hover() >= 0}>
            <rect x={PAD_L + hover() * bandW()} y={PAD_T} width={bandW()} height={plotH()} fill="rgba(255,255,255,0.04)"></rect>
          </Show>

          {/* ReferenceLine y={avg} */}
          <Show when={props.referenceLine != null && props.referenceLine >= 0 && props.referenceLine <= yMax()}>
            <line
              x1={PAD_L}
              x2={w() - PAD_R}
              y1={yOf(props.referenceLine!)}
              y2={yOf(props.referenceLine!)}
              stroke="rgba(255,255,255,0.45)"
              stroke-dasharray="4 4"
            ></line>
          </Show>

          {/* Bar (rounded top corners, maxBarSize cap) */}
          <For each={bars()}>
            {(b) => (
              <Show when={b.h > 0}>
                <path d={topRoundedBar(b.x, b.y, barW(), b.h, props.radius ?? 5)} fill={props.fill ?? 'oklch(1 0 0)'} fill-opacity={props.fillOpacity ?? 0.85}></path>
              </Show>
            )}
          </For>
        </svg>

        {/* Tooltip (legacy WeekTip) */}
        <Show when={hover() >= 0 && bars()[hover()] && props.data[hover()]}>
          <div
            class="pointer-events-none absolute z-50 glass-strong rounded-lg px-3 py-2 text-xs elev-2 whitespace-nowrap"
            style={`left: ${bars()[hover()]!.x + barW() / 2}px; top: ${bars()[hover()]!.y}px; transform: translate(-50%, -120%)`}
          >
            <p class="text-muted-foreground">{props.tooltipLabel ? props.tooltipLabel(props.data[hover()]!) : String(props.data[hover()]![props.xKey ?? 'label'] ?? '')}</p>
            <p class="font-medium tabular">{props.tooltipDetail ? props.tooltipDetail(props.data[hover()]!) : `${vals()[hover()]}${props.suffix ?? 'h'}`}</p>
          </div>
        </Show>
      </Show>
    </div>
  )
}
