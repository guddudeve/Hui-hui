import { omit } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { cn } from '@/lib/utils'

// PORT-NOTE: the Svelte source typed the `...rest` bucket as
// `Record<string, unknown>`; it maps to Solid's button attribute types so the
// spread stays strictly typed (same call-site surface). The rest is a
// reactive `omit()` view — Solid 2.0's replacement for splitProps.
type PillProps = {
	active?: boolean
	onclick?: () => void
	class?: string
	children?: JSX.Element
} & JSX.ButtonHTMLAttributes<HTMLButtonElement>

export default function Pill(props: PillProps): JSX.Element {
	const rest = omit(props, 'active', 'onclick', 'class', 'children')

	return (
		<button
			onClick={() => props.onclick?.()}
			class={cn(
				'rounded-full px-3.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap',
				props.active
					? 'bg-cream text-cream-foreground elev-1'
					: 'bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground border border-border',
				props.class
			)}
			{...rest}
		>
			{props.children}
		</button>
	)
}
