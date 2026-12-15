import { For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { cn } from '@/lib/utils'

interface SegmentedProps<T extends string> {
	options: { value: T; label: string }[]
	value: T
	onchange: (v: T) => void
}

export default function Segmented<T extends string>(props: SegmentedProps<T>): JSX.Element {
	return (
		<div class="inline-flex items-center gap-1 rounded-full bg-white/5 border border-border p-1">
			<For each={props.options}>
				{(o) => (
					<button
						type="button"
						aria-pressed={props.value === o.value ? 'true' : 'false'}
						onClick={() => props.onchange(o.value)}
						class={cn(
							'rounded-full px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0',
							props.value === o.value ? 'bg-cream text-cream-foreground' : 'text-muted-foreground hover:text-foreground'
						)}
					>
						{o.label}
					</button>
				)}
			</For>
		</div>
	)
}
