import { createMemo, For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { monthStats } from './shared'
import { BookOpen, ArrowRight } from '@/components/icons'

export default function WidgetRadialGauge(): JSX.Element {
	// RADIAL GAUGE — the reference's tick-ring: 60 dashes lit proportionally to
	// the monthly goal, total in the middle, legend dots and a full-width
	// "View Detail" footer button into Analytics.
	const studyHeatmap = createMemo(() => app.studyHeatmap)
	const goal = createMemo(() => app.dailyGoalHours)
	const gauge = createMemo(() => monthStats(studyHeatmap(), goal()))
	const TICKS = 60
	const lit = createMemo(() => Math.round(gauge().pct * TICKS))
	const TICK_INDEXES = Array.from({ length: TICKS }, (_, i) => i)

	return (
		<div class="flex flex-col h-full min-h-0 items-center">
			<div class="relative w-full flex-1 min-h-0 grid place-items-center">
				<div class="relative aspect-square h-full max-h-[240px] max-w-full">
					<svg viewBox="0 0 220 220" class="h-full w-full" aria-hidden="true">
						<For each={TICK_INDEXES}>
							{(i) => (
								<line
									x1="110" y1="16" x2="110" y2="30"
									transform={`rotate(${(i / TICKS) * 360} 110 110)`}
									stroke={i < lit() ? 'oklch(0.97 0 0)' : 'oklch(1 0 0 / 0.10)'}
									stroke-width="3.5"
									stroke-linecap="round"
								></line>
							)}
						</For>
					</svg>
					<div class="absolute inset-0 flex flex-col items-center justify-center text-center">
						<span class="grid size-8 place-items-center rounded-lg bg-white/[0.06] ring-1 ring-white/[0.07]">
							<BookOpen class="size-3.5 text-white/75" aria-hidden="true" />
						</span>
						<p class="mt-2 text-[12px] uppercase tracking-[0.1em] text-muted-foreground">Monthly goal</p>
						<p class="mt-0.5 text-[30px] font-light tracking-tight tabular leading-none">
							{gauge().hours}
							<span class="text-base text-muted-foreground ml-0.5">h</span>
						</p>
						<p class="text-[12px] text-muted-foreground tabular mt-1.5">of {gauge().target}h · {Math.round(gauge().pct * 100)}%</p>
					</div>
				</div>
			</div>
			{/* hairline-separated footer zone — legend + action anchor the tile's base
					(the reference's divider-framed card footers) instead of floating in
					leftover space. */}
			<div class="mt-1.5 w-full border-t border-white/[0.05] pt-2.5">
				<div class="flex items-center justify-center gap-4 text-[12px] text-muted-foreground">
					<span class="flex items-center gap-1.5"><span class="size-1.5 rounded-full bg-white/85"></span>Studied</span>
					<span class="flex items-center gap-1.5"><span class="size-1.5 rounded-full bg-white/15"></span>Remaining</span>
				</div>
				<button
					onClick={() => app.setTab('analytics')}
					class="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/[0.05] py-2 text-xs font-medium transition-colors hover:bg-white/10"
				>
					View Detail <ArrowRight class="size-3.5" aria-hidden="true" />
				</button>
			</div>
		</div>
	)
}
