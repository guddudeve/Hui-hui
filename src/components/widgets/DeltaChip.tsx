import { createMemo, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { cn } from '@/lib/utils'
import { GOOD, BAD } from './shared'

// The reference's signature delta chip: tiny dot + arrow + value + tail.
// `unit` switches '%' for volume metrics to ' pts' for score deltas.
type DeltaChipProps = {
	pct: number | null
	unit?: string
	tail: string
	pill?: boolean
}

export default function DeltaChip(props: DeltaChipProps): JSX.Element {
	const color = createMemo(() => (props.pct !== null && props.pct >= 0 ? GOOD : BAD))

	return (
		<Show
			when={props.pct === null}
			fallback={
				<span
					class={cn(
						'inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap',
						props.pill && 'rounded-full px-2.5 py-1 ring-1 ring-white/[0.06]'
					)}
					style={`color: ${color()};${props.pill ? ` background: color-mix(in oklab, ${color()} 10%, transparent);` : ''}`}
				>
					<span class="size-1 rounded-full shrink-0" style={`background: ${color()}`}></span>
					{props.pct! >= 0 ? '↑' : '↓'} {Math.abs(props.pct!)}{props.unit ?? '%'} {props.tail}
				</span>
			}
		>
			<span class="text-[12px] text-muted-foreground">no prior {props.tail}</span>
		</Show>
	)
}
