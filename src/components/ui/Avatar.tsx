import { createMemo } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { cn } from '@/lib/utils'

interface AvatarProps {
	name: string
	size?: number
	class?: string
}

export default function Avatar(props: AvatarProps): JSX.Element {
	const size = () => props.size ?? 36
	const initials = createMemo(() => {
		const trimmed = props.name.trim()
		if (!trimmed) return '?'
		return trimmed
			.split(/\s+/)
			.map((p) => p[0]?.toUpperCase() ?? '')
			.slice(0, 2)
			.join('')
	})

	return (
		<div
			class={cn(
				'grid place-items-center rounded-full bg-gradient-to-br from-white/15 to-white/5 border border-border text-foreground font-medium',
				props.class
			)}
			style={`width: ${size()}px; height: ${size()}px; font-size: ${size() * 0.36}px`}
			aria-hidden="true"
		>
			{initials()}
		</div>
	)
}
