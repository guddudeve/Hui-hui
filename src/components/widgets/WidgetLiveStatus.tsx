import { createMemo, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { Radio } from '@/components/icons'

export default function WidgetLiveStatus(): JSX.Element {
	const live = createMemo(() => app.liveSessions.find((l) => l.isLive))

	return (
		<div class="flex items-center justify-between h-full gap-3">
			<div class="min-w-0">
				<div class="flex items-center gap-2">
					<Radio class="size-4 text-destructive shrink-0" aria-hidden="true" />
					<span class="text-sm font-medium truncate">{live() ? 'Live Now' : 'Next in 2h'}</span>
					<Show when={live()}>
						<span class="size-1.5 rounded-full bg-destructive live-dot shrink-0" aria-hidden="true"></span>
					</Show>
				</div>
				<p class="text-xs text-muted-foreground mt-0.5 truncate">
					{live() ? `${live()!.subject} · ${live()!.viewers.toLocaleString()} watching` : 'Chemistry · Equilibrium'}
				</p>
			</div>
			<button
				type="button"
				onClick={() => app.setTab('learning')}
				class="shrink-0 rounded-full bg-primary text-primary-foreground px-3.5 py-1.5 text-xs font-medium transition-opacity hover:opacity-85 active:opacity-75"
			>
				{live() ? 'Join' : 'View'}
			</button>
		</div>
	)
}
