import { Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { Search, X } from '@/components/icons'
import { cn } from '@/lib/utils'

// Shared search field (Task 42) — one glassy, keyboard-friendly search box
// used across Notes, Tests, Doubts and the Library lecture finder so the
// discovery language stays identical everywhere. Esc clears, ⌘/Ctrl+K is
// NOT bound here (the shell owns global shortcuts) — pages bind it locally.

// PORT-NOTE: the Svelte source used `value = $bindable('')` (two-way bind).
// Solid has no bind: — the parent passes `value={query()}` plus this
// `onInput(value)` callback and stays the single source of truth, matching
// the rulebook's `bind:value` mapping.
interface SearchInputProps {
	value?: string
	onInput?: (value: string) => void
	placeholder?: string
	class?: string
}

export default function SearchInput(props: SearchInputProps): JSX.Element {
	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			props.onInput?.('')
			;(e.currentTarget as HTMLElement | null)?.blur()
		}
	}

	return (
		<div class={cn('relative flex items-center min-w-0', props.class)}>
			<Search class="pointer-events-none absolute left-3 size-3.5 text-muted-foreground" aria-hidden="true" />
			<input
				type="text"
				value={props.value ?? ''}
				onInput={(e) => props.onInput?.(e.currentTarget.value)}
				placeholder={props.placeholder ?? 'Search…'}
				aria-label={props.placeholder ?? 'Search…'}
				onKeyDown={onKeydown}
				class="w-full h-9 rounded-xl bg-white/5 border border-border pl-9 pr-8 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none transition-all focus:bg-white/[0.08] focus:border-white/25 focus:ring-2 focus:ring-white/10"
			/>
			<Show when={props.value}>
				<button
					onClick={() => props.onInput?.('')}
					class="absolute right-2 grid place-items-center size-5 rounded-full bg-white/10 text-muted-foreground hover:bg-white/20 hover:text-foreground transition-colors"
					aria-label="Clear search"
				>
					<X class="size-3" />
				</button>
			</Show>
		</div>
	)
}
