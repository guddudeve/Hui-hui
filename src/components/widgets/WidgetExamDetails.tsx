import { createMemo, For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { monthStats } from './shared'
import { cn } from '@/lib/utils'
import { Pencil } from '@/components/icons'

export default function WidgetExamDetails(): JSX.Element {
	// EXAM DETAILS — the reference's ledger card: label/value rows with hairline
	// dividers and a status pill, all derived from the countdown + goal settings.
	const countdownLabel = createMemo(() => app.countdownLabel || app.profile.examName || 'Exam Day')
	const countdownDate = createMemo(() => app.customCountdownDate)
	const ledger = createMemo(() => monthStats(app.studyHeatmap, app.dailyGoalHours))
	const daysLeft = createMemo(() => {
		const ts = new Date(countdownDate()).getTime()
		return Number.isFinite(ts) ? Math.max(0, Math.ceil((ts - Date.now()) / 86_400_000)) : 0
	})
	const status = createMemo(() => (ledger().pct >= 0.75 ? 'On track' : ledger().pct >= 0.4 ? 'Building up' : 'Push harder'))
	const rows = createMemo(() => {
		const d = new Date(countdownDate())
		const dateText = Number.isFinite(d.getTime())
			? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
			: 'No date set'
		return [
			{ k: 'Exam', v: countdownLabel() },
			{ k: 'Date', v: dateText },
			{ k: 'Days left', v: `${daysLeft()}d` },
			{ k: 'This month', v: `${ledger().hours}h / ${ledger().target}h` },
		]
	})

	return (
		<div class="flex h-full min-h-0 flex-col">
			<div class="flex items-center justify-between">
				<span class="text-[12px] uppercase tracking-[0.1em] font-medium text-muted-foreground">Exam day</span>
				<button
					onClick={() => {
						app.setTab('profile')
						app.jumpToSettings()
					}}
					aria-label="Edit exam settings"
					class="grid size-5 place-items-center rounded-full bg-white/5 text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
				>
					<Pencil class="size-2.5" aria-hidden="true" />
				</button>
			</div>
			<div class="mt-1 flex-1 min-h-0">
				<For each={rows()}>
					{(r) => (
						<div class="flex items-center justify-between border-b border-white/[0.05] py-[5.5px]">
							<span class="text-[12px] text-muted-foreground">{r.k}</span>
							<span class="text-[12px] font-medium tabular truncate max-w-[60%] text-right">{r.v}</span>
						</div>
					)}
				</For>
			</div>
			<div class="flex items-center justify-between pt-1">
				<span class="text-[12px] text-muted-foreground">Status</span>
				<span
					class={cn(
						'rounded-md px-2 py-0.5 text-[12px] font-medium',
						ledger().pct >= 0.75 ? 'bg-primary text-primary-foreground elev-1' : 'bg-white/[0.08] text-white/80'
					)}
				>
					{status()}
				</span>
			</div>
		</div>
	)
}
