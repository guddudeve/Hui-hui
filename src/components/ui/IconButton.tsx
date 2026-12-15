import { omit } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { cn } from '@/lib/utils'

// PORT-NOTE: the Svelte source typed the `...rest` bucket as
// `Record<string, unknown>`; it maps to Solid's button attribute types so the
// spread stays strictly typed (same call-site surface). The rest is a
// reactive `omit()` view — Solid 2.0's replacement for splitProps.
type IconButtonProps = {
	onclick?: () => void
	class?: string
	label: string
	active?: boolean
	children?: JSX.Element
} & JSX.ButtonHTMLAttributes<HTMLButtonElement>

export default function IconButton(props: IconButtonProps): JSX.Element {
	const rest = omit(props, 'onclick', 'class', 'label', 'active', 'children')

	return (
		<button
			aria-label={props.label}
			onClick={() => props.onclick?.()}
			class={cn(
				'grid place-items-center rounded-full size-9 transition-all border border-border',
				props.active
					? 'bg-primary text-primary-foreground'
					: 'bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground',
				props.class
			)}
			{...rest}
		>
			{props.children}
		</button>
	)
}
