import { Show } from 'solid-js'
import type { JSX } from '@solidjs/web'

interface EmptyStateProps {
	icon: JSX.Element
	title: string
	hint?: string
	cta?: JSX.Element
}

export default function EmptyState(props: EmptyStateProps): JSX.Element {
	return (
		<div class="flex flex-col items-center justify-center gap-3 text-center h-full text-muted-foreground">
			<div class="grid place-items-center size-14 rounded-2xl bg-white/5 border border-border">{props.icon}</div>
			<div>
				<p class="text-sm font-medium text-foreground">{props.title}</p>
				<Show when={props.hint}>
					<p class="text-xs mt-1">{props.hint}</p>
				</Show>
			</div>
			{props.cta}
		</div>
	)
}
