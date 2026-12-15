import { createMemo, For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import Header from './Header'
import { cn } from '@/lib/utils'
import { BookMarked } from '@/components/icons'

export default function WidgetTestDue(): JSX.Element {
	const due = createMemo(() =>
		app.tests.filter((t) => t.deadlineHours !== null).sort((a, b) => a.deadlineHours! - b.deadlineHours!).slice(0, 3)
	)

	return (
		<div class="flex flex-col h-full">
			<Header title="Tests Due" icon={<BookMarked class="size-3.5" aria-hidden="true" />} />
			<div class="flex-1 space-y-2 overflow-y-auto scroll-thin mt-1">
				<For each={due()}>
					{(t) => (
						<div class="flex items-center gap-2">
							<span class={cn('size-1.5 rounded-full shrink-0', t.deadlineHours! < 24 ? 'bg-destructive' : 'bg-warning')}></span>
							<span class="flex-1 min-w-0">
								<span class="block text-xs truncate">{t.name}</span>
								<span class="text-[12px] text-muted-foreground">{t.deadlineHours}h left</span>
							</span>
							<button onClick={() => app.setTab('tests')} class="rounded-full bg-white/[0.07] px-2.5 py-1 text-[12px] hover:bg-white/10">Start</button>
						</div>
					)}
				</For>
			</div>
		</div>
	)
}
