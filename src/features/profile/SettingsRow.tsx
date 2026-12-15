import { Show } from 'solid-js'
import type { JSX } from '@solidjs/web'

// Port of legacy _legacy/settings-row.svelte — one settings line: label +
// optional hint on the left, control on the right. Lives next to
// SettingsPanel.tsx (its only consumer).
interface SettingsRowProps {
	label: string
	hint?: string
	children?: JSX.Element
}

export default function SettingsRow(props: SettingsRowProps): JSX.Element {
	return (
		<div class="flex items-center justify-between gap-4 py-2.5">
			<div>
				<p class="text-sm">{props.label}</p>
				<Show when={props.hint}>
					<p class="text-[12px] text-muted-foreground mt-0.5">{props.hint}</p>
				</Show>
			</div>
			{props.children}
		</div>
	)
}
