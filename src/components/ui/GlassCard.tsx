import { omit } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { cn } from '@/lib/utils'

// PORT-NOTE: the Svelte source typed the `...rest` bucket as
// `Record<string, unknown>`; it maps to Solid's div attribute types so the
// spread stays strictly typed (same call-site surface). The rest is a
// reactive `omit()` view — Solid 2.0's replacement for splitProps.
type GlassCardProps = {
	class?: string
	strong?: boolean
	children?: JSX.Element
} & JSX.HTMLAttributes<HTMLDivElement>

export default function GlassCard(props: GlassCardProps): JSX.Element {
	const rest = omit(props, 'class', 'strong', 'children')

	return (
		<div class={cn(props.strong ? 'glass-strong' : 'glass', 'rounded-2xl elev-1', props.class)} {...rest}>
			{props.children}
		</div>
	)
}
