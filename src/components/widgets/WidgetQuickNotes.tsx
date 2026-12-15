import { createMemo, For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import Header from './Header'
import { StickyNote } from '@/components/icons'

export default function WidgetQuickNotes(): JSX.Element {
	const notes = createMemo(() => app.notes.slice(0, 2))

	return (
		<div class="flex flex-col h-full">
			<Header title="Quick Notes" icon={<StickyNote class="size-3.5" aria-hidden="true" />} />
			<textarea
				value={app.quickScratch}
				onInput={(e) => app.setQuickScratch(e.currentTarget.value)}
				placeholder="Jot something down…"
				class="w-full resize-none rounded-lg bg-white/5 p-2 text-xs outline-none focus:bg-white/[0.08] h-14 scroll-thin"
			></textarea>
			<div class="mt-2 space-y-1 overflow-y-auto scroll-thin">
				<For each={notes()}>
					{(n) => <p class="text-[12px] text-muted-foreground truncate">· {n.title}</p>}
				</For>
			</div>
		</div>
	)
}
