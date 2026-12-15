import { createMemo, For, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import Header from './Header'
import { smoothPath, GOOD, BAD } from './shared'
import { cn } from '@/lib/utils'
import { Target } from '@/components/icons'

// Accuracy Trend (Task 44) — compact dashboard tile: latest test accuracy
// vs the attempt before it, with a spark line across the last 8 attempts
// and the personal-best marker. Fuel = the persisted history slice, same
// as the analytics page reads, so it needs no extra API traffic.
const W = 100
const H = 34
const PAD = 3

export default function WidgetAccuracyTrend(): JSX.Element {
	// Oldest → newest so the line reads left-to-right through time.
	const attempts = createMemo(() =>
		app.history
			.slice(0, 8)
			.map((h) => ({ id: h.id, name: h.name, pct: h.total ? (h.score / h.total) * 100 : 0 }))
			.reverse()
	)
	const latest = createMemo(() => attempts().at(-1) ?? null)
	const prev = createMemo(() => attempts().at(-2) ?? null)
	const delta = createMemo(() => (latest() && prev() ? Math.round(latest()!.pct - prev()!.pct) : null))
	const best = createMemo(() => (attempts().length ? Math.max(...attempts().map((a) => a.pct)) : 0))

	const points = createMemo(() =>
		attempts().map((a, i) => ({
			x: attempts().length === 1 ? W / 2 : PAD + (i * (W - PAD * 2)) / (attempts().length - 1),
			y: H - PAD - (a.pct / 100) * (H - PAD * 2),
			pct: a.pct,
			name: a.name,
		}))
	)
	const path = createMemo(() => smoothPath(points()))
	const areaPath = createMemo(() =>
		path() ? `${path()} L ${points().at(-1)!.x.toFixed(2)} ${H} L ${points()[0]!.x.toFixed(2)} ${H} Z` : ''
	)

	return (
		<div class="flex flex-col h-full">
			<Header title="Accuracy Trend" onclick={() => app.setTab('analytics')} icon={<Target class="size-3.5" aria-hidden="true" />} />
			<Show
				when={latest()}
				fallback={<p class="text-xs text-muted-foreground mt-2">Attempt a test to start your accuracy trend.</p>}
			>
				{(l) => (
					<>
						<div class="flex items-baseline gap-2 mt-1">
							<span class="text-[28px] font-light tracking-tight tabular leading-none">{Math.round(l().pct)}%</span>
							<Show
								when={delta() !== null}
								fallback={<span class="text-xs text-muted-foreground">first attempt</span>}
							>
								<span class="text-xs flex items-center tabular" style={`color: ${delta()! >= 0 ? GOOD : BAD}`}>
									{delta()! >= 0 ? `+${delta()}` : `${delta()}`} pts vs prev
								</span>
							</Show>
						</div>
						<p class="text-[12px] text-muted-foreground truncate mt-0.5" title={l().name}>{l().name}</p>
					</>
				)}
			</Show>
			<div class="mt-auto">
				<Show
					when={points().length >= 2}
					fallback={
						<p class={cn('text-[12px] text-muted-foreground mt-3', latest() && 'opacity-70')}>
							{latest() ? 'One more attempt unlocks the trend line.' : 'The trend line appears after two attempts.'}
						</p>
					}
				>
					<svg
						viewBox={`0 0 ${W} ${H}`}
						class="w-full h-10 overflow-visible"
						role="img"
						aria-label={`Accuracy across your last ${attempts().length} tests`}
						preserveAspectRatio="none"
					>
						<defs>
							<linearGradient id="acc-trend-fill" x1="0" y1="0" x2="0" y2="1">
								<stop offset="0%" stop-color="white" stop-opacity="0.22" />
								<stop offset="100%" stop-color="white" stop-opacity="0" />
							</linearGradient>
						</defs>
						<path d={areaPath()} fill="url(#acc-trend-fill)" stroke="none"></path>
						<path d={path()} fill="none" stroke="white" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"></path>
						<For each={points()}>
							{(p) => (
								<circle
									cx={p.x}
									cy={p.y}
									r={p.pct >= best() ? 2.6 : 1.7}
									fill={p.pct >= best() ? 'white' : 'rgba(255,255,255,0.55)'}
								>
									<title>{p.name} · {Math.round(p.pct)}%</title>
								</circle>
							)}
						</For>
					</svg>
					<div class="flex items-center justify-between text-[12px] text-muted-foreground mt-1">
						<span>last {attempts().length} attempts</span>
						<span class="tabular">best {Math.round(best())}%</span>
					</div>
				</Show>
			</div>
		</div>
	)
}
