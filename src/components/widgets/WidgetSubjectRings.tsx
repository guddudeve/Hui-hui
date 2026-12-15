import { createMemo, For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app, useSubjectProgress } from '@/state/store.solid'
import Header from './Header'
import { ProgressRing } from '@/components/ui'
import { TrendingUp } from '@/components/icons'

export default function WidgetSubjectRings(): JSX.Element {
	const SUBJECTS = createMemo(() => app.subjects) // in-app DB (Task 27)
	const subjectProgress = createMemo(() => useSubjectProgress())
	const core = createMemo(() => SUBJECTS().slice(0, 3))

	return (
		<div class="flex flex-col h-full">
			<Header title="Subject Progress" icon={<TrendingUp class="size-3.5" aria-hidden="true" />} />
			<div class="flex items-center justify-around flex-1">
				<For each={core()}>
					{(s) => (
						<div class="flex flex-col items-center gap-1.5">
							<ProgressRing value={subjectProgress()[s.id]} size={68} stroke={7}>
								<span class="text-sm font-light tabular">{Math.round(subjectProgress()[s.id] * 100)}</span>
							</ProgressRing>
							<span class="text-[12px] text-muted-foreground">{s.name}</span>
						</div>
					)}
				</For>
			</div>
		</div>
	)
}
