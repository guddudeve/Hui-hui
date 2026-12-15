import { Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { cn } from '@/lib/utils'
import { ArrowUpRight } from '@/components/icons'

// Shared widget tile header: tiny uppercase icon + title, with either a
// right-aligned custom `action` snippet or the default "Open" arrow wired
// to `onclick` (the legacy action-function form).
// PORT-NOTE: Svelte snippets (`icon` / `action`) map to plain JSX slots.
type HeaderProps = {
	title: string
	icon?: JSX.Element
	action?: JSX.Element
	onclick?: () => void
	full?: boolean
}

export default function Header(props: HeaderProps): JSX.Element {
	return (
		<div class={cn('flex items-center gap-1.5 text-muted-foreground', props.full ? 'justify-center' : 'justify-between')}>
			<span class="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.1em] font-medium">
				{props.icon}
				{props.title}
			</span>
			<Show
				when={props.onclick}
				fallback={
					<Show when={props.action}>
						{props.action}
					</Show>
				}
			>
				<button onClick={() => props.onclick?.()} class="hover:text-foreground" aria-label="Open">
					<ArrowUpRight class="size-3.5" aria-hidden="true" />
				</button>
			</Show>
		</div>
	)
}
