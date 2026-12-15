import { createMemo, createSignal, For, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import type { HistorySlice, Period } from '@/domain/self-stats'
import { periodDelta, windowSeries } from '@/domain/self-stats'
import Header from './Header'
import { cn } from '@/lib/utils'
import { UserRound, ArrowUpRight, ArrowDownRight } from '@/components/icons'

export default function WidgetMomentum(): JSX.Element {
	const [period, setPeriod] = createSignal<Period>('week')
	const PERIODS: Period[] = ['week', 'month']
	const d = createMemo(() => periodDelta(app.history as HistorySlice[], period(), app.studyHeatmap))
	const series = createMemo(() => windowSeries(period(), app.studyHeatmap))
	const max = createMemo(() => Math.max(1, ...series()))

	const minutesDelta = createMemo(() => d().minutes - d().prevMinutes)
	const pctChange = createMemo(() => (d().prevMinutes > 0 ? Math.round((minutesDelta() / d().prevMinutes) * 100) : null))

	return (
		<div class="flex flex-col h-full">
			<Header title="Momentum" onclick={() => app.setTab('analytics')} icon={<UserRound class="size-3.5" aria-hidden="true" />} />
			<div class="flex items-center gap-1 mt-1">
				<For each={PERIODS}>
					{(p) => (
						<button
							onClick={() => setPeriod(p)}
							class={cn(
								'rounded-full px-2 py-0.5 text-[12px] font-medium transition-colors',
								period() === p ? 'bg-white text-black' : 'bg-white/[0.07] text-muted-foreground hover:text-foreground'
							)}
						>
							This {p}
						</button>
					)}
				</For>
				<span class="ml-auto text-[12px] text-muted-foreground">vs {d().prevLabel}</span>
			</div>

			<div class="flex items-baseline gap-2 mt-2">
				<span class="text-[28px] font-light tracking-tight tabular leading-none">{(d().minutes / 60).toFixed(1)}h</span>
				<Show
					when={minutesDelta() !== 0}
					fallback={<span class="text-xs text-muted-foreground">±0</span>}
				>
					<span class={cn('text-xs flex items-center', minutesDelta() > 0 ? 'text-primary' : 'text-white/50')}>
						<Show when={minutesDelta() > 0} fallback={<ArrowDownRight class="size-3" aria-hidden="true" />}>
							<ArrowUpRight class="size-3" aria-hidden="true" />
						</Show>
						{pctChange() !== null ? `${Math.abs(pctChange()!)}%` : `${Math.abs(minutesDelta() / 60).toFixed(1)}h`}
					</span>
				</Show>
			</div>
			<p class="text-[12px] text-muted-foreground mt-0.5">studied · was {(d().prevMinutes / 60).toFixed(1)}h {d().prevLabel}</p>

			{/* window sparkline — your own last 7/30 days */}
			<div class="flex items-end gap-[2px] h-8 mt-2" role="img" aria-label={`Study minutes per day, this ${period()}`}>
				<For each={series()}>
					{(m, i) => (
						<span
							title={`${Math.floor(m / 60)}h ${m % 60}m`}
							class={cn('flex-1 rounded-sm min-w-[3px]', i() === series().length - 1 ? 'bg-white' : 'bg-white/25')}
							style={`height: ${Math.max(6, (m / max()) * 100)}%`}
						></span>
					)}
				</For>
			</div>

			<div class="mt-auto grid grid-cols-2 gap-2 pt-1">
				<div>
					<p class="text-sm font-medium tabular leading-none">
						{d().activeDays} <span class="text-[12px] text-muted-foreground font-normal">/ {d().prevActiveDays} {d().prevLabel}</span>
					</p>
					<p class="text-[12px] text-muted-foreground mt-0.5">active days</p>
				</div>
				<div>
					<p class="text-sm font-medium tabular leading-none">
						{d().tests} <span class="text-[12px] text-muted-foreground font-normal">/ {d().prevTests} {d().prevLabel}</span>
					</p>
					<p class="text-[12px] text-muted-foreground mt-0.5">tests taken</p>
				</div>
			</div>
		</div>
	)
}
