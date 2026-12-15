import { createMemo, For, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import Header from './Header'
import StudyHeatmap from './StudyHeatmap'
import { CalendarDays } from '@/components/icons'

export default function WidgetHeatmap(): JSX.Element {
	// Task 29: the streak lives in the store and is DERIVED from this same
	// heatmap (computeStreak in store.ts) — every surface reads one number.
	const streak = createMemo(() => app.streak)

	// Cold-boot guard: on a fresh install / cleared storage the store's
	// studyHeatmap is [] until the catalog hydrates — the best-day reduce
	// below seeds with studyHeatmap[0] (undefined on an empty array) and
	// crashed on best.minutes (caught in cold-profile QA). A quiet skeleton
	// holds the card until the in-app DB lands (same as WidgetNextClass).
	const total = createMemo(() => app.studyHeatmap.reduce((a, c) => a + c.minutes, 0))
	const activeDays = createMemo(() => app.studyHeatmap.filter((c) => c.minutes > 0).length)
	// Empty-array fallback keeps the deriveds crash-free pre-hydration (the
	// skeleton branch renders first — this mirrors the legacy early return).
	const best = createMemo(() =>
		app.studyHeatmap.length
			? app.studyHeatmap.reduce((a, c) => (c.minutes > a.minutes ? c : a), app.studyHeatmap[0]!)
			: { date: '', minutes: 0 }
	)
	const stats = createMemo(() => [
		{ label: 'Active days', value: `${activeDays()}/105` },
		{ label: 'Day streak', value: `${streak()}` },
		{ label: 'Best day', value: `${(best().minutes / 60).toFixed(1)}h` },
		{ label: 'Total', value: `${Math.round(total() / 60)}h` },
	])

	return (
		<Show
			when={!app.studyHeatmap.length}
			fallback={
				<div class="flex flex-col h-full">
					<Header title="Study Consistency · 15 weeks" icon={<CalendarDays class="size-3.5" aria-hidden="true" />} />
					<div class="flex-1 flex items-center gap-6 min-w-0">
						<div class="overflow-x-auto scroll-none">
							<StudyHeatmap />
						</div>
						<div class="grid grid-cols-2 gap-x-6 gap-y-2 shrink-0 ml-auto pr-2">
							<For each={stats()}>
								{(s) => (
									<div>
										<p class="text-sm font-medium tabular leading-none">{s.value}</p>
										<p class="text-[12px] text-muted-foreground mt-1">{s.label}</p>
									</div>
								)}
							</For>
						</div>
					</div>
					<div class="flex items-center gap-1.5 mt-2 text-[12px] text-muted-foreground">
						Less
						<span class="size-[11px] rounded-[3px] bg-white/[0.05]"></span>
						<span class="size-[11px] rounded-[3px] bg-white/20"></span>
						<span class="size-[11px] rounded-[3px] bg-white/40"></span>
						<span class="size-[11px] rounded-[3px] bg-white/65"></span>
						<span class="size-[11px] rounded-[3px] bg-white/90"></span>
						More
					</div>
				</div>
			}
		>
			<div class="flex flex-col h-full" aria-busy="true" aria-live="polite">
				<Header title="Study Consistency · 15 weeks" icon={<CalendarDays class="size-3.5" aria-hidden="true" />} />
				<div class="flex-1 flex items-center">
					<StudyHeatmap />
				</div>
			</div>
		</Show>
	)
}
