import { createMemo, For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { monthStats } from './shared'
import { ArrowUpRight } from '@/components/icons'

export default function WidgetUsageBars(): JSX.Element {
	// GOAL USAGE — the reference's segmented strip, translated: one thin tick
	// per day of the last 30, toned by that day's relationship to the goal
	// (met / building / rest) — the same marquee precision as the reference's
	// "Active customers" bar, driven by the same honest day-level data the
	// heatmap already owns. Legend doubles as the share readout.
	const ms = createMemo(() => monthStats(app.studyHeatmap, app.dailyGoalHours))
	const month = createMemo(() => ms().month)
	const hours = createMemo(() => ms().hours)
	const goalMin = createMemo(() => app.dailyGoalHours * 60)
	const denom = createMemo(() => Math.max(1, month().length))
	const segs = createMemo(() =>
		[
			{ label: 'Above goal', days: month().filter((c) => c.minutes >= goalMin()).length, color: 'oklch(0.97 0 0 / 0.85)' },
			{ label: 'Building', days: month().filter((c) => c.minutes > 0 && c.minutes < goalMin()).length, color: 'oklch(1 0 0 / 0.4)' },
			{ label: 'Rest', days: month().filter((c) => c.minutes <= 0).length, color: 'oklch(1 0 0 / 0.12)' },
		].map((s) => ({ ...s, pct: Math.round((s.days / denom()) * 100) }))
	)
	// Per-day tick tones — the strip renders one tick per day in window order.
	const tickColor = (minutes: number) =>
		minutes >= goalMin() ? 'oklch(0.97 0 0 / 0.85)' : minutes > 0 ? 'oklch(1 0 0 / 0.4)' : 'oklch(1 0 0 / 0.12)'

	return (
		<div class="flex flex-col h-full min-h-0">
			<div class="flex items-center justify-between">
				<span class="text-[12px] uppercase tracking-[0.1em] font-medium text-muted-foreground">Goal usage</span>
				<button
					onClick={() => {
						app.setTab('profile')
						app.jumpToSettings()
					}}
					class="flex items-center gap-1 text-[12px] text-muted-foreground transition-colors hover:text-foreground"
				>
					Adjust goal <ArrowUpRight class="size-3" aria-hidden="true" />
				</button>
			</div>
			<div class="mt-2 flex items-baseline justify-between gap-2">
				<p class="text-[28px] font-light tracking-tight tabular leading-none">
					{hours()}
					<span class="text-sm text-muted-foreground ml-0.5">h</span>
				</p>
				<p class="text-[12px] text-muted-foreground/80">studied this month</p>
			</div>
			<div class="mt-auto">
				{/* day-granular tick strip: flex-1 ticks share the track evenly */}
				<div class="flex h-2.5 items-stretch gap-[2.5px]" role="img" aria-label={`Last ${month().length} days against your goal`} title="One tick per day — bright ticks met your goal">
					<For each={month()}>
						{(c) => <span class="flex-1 min-w-[2px] rounded-full" style={`background: ${tickColor(c.minutes)}`}></span>}
					</For>
				</div>
				{/* legend doubles as the share readout (dot · label · pct) */}
				<div class="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] text-muted-foreground tabular">
					<For each={segs()}>
						{(s) => (
							<span class="flex items-center gap-1.5">
								<span class="size-1.5 rounded-full" style={`background: ${s.color}`}></span>
								{s.label}
								<span class="text-foreground/70 font-medium">{s.pct}%</span>
							</span>
						)}
					</For>
				</div>
			</div>
		</div>
	)
}
