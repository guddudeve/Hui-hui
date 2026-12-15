import { createMemo, For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import Header from './Header'
import { Activity as ActivityIcon } from '@/components/icons'

export default function WidgetRecentActivity(): JSX.Element {
	const activity = createMemo(() => app.activity.slice(0, 5))

	return (
		<div class="flex flex-col h-full">
			<Header title="Recent Activity" icon={<ActivityIcon class="size-3.5" aria-hidden="true" />} />
			<div class="flex-1 space-y-2 overflow-y-auto scroll-thin mt-1">
				<For each={activity()}>
					{(a) => (
						<div class="flex gap-2">
							<span class="mt-1 size-1.5 rounded-full bg-primary/70 shrink-0"></span>
							<span class="min-w-0">
								<span class="block text-[12px] line-clamp-1">{a.label}</span>
								<span class="text-[12px] text-muted-foreground">
									{a.minutesAgo < 60 ? `${a.minutesAgo}m` : `${Math.floor(a.minutesAgo / 60)}h`} ago
								</span>
							</span>
						</div>
					)}
				</For>
			</div>
		</div>
	)
}
