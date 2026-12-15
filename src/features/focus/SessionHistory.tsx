// ============================================================================
// SessionHistory — the history list of the Focus Studio (§11F).
// ----------------------------------------------------------------------------
// Purely presentational: the parent passes the service's reactive history
// (newest first) and this renders rows (mode pill · minutes tabular ·
// completed check / partial-skipped label · relative time) with the long-list
// rule applied — the list scrolls inside a capped, thin-scrollbar container.
// ============================================================================
import { For, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { History, Check } from '@/components/icons'
import { GlassCard, EmptyState } from '@/components/ui'
import { MODE_LABELS } from '@/services/focus.service.solid'
import type { FocusSessionRecord } from '@/api/contracts/entities'

interface SessionHistoryProps {
	records: FocusSessionRecord[]
}

// PORT-NOTE: props stay reactive (the service replaces `history` on every log).
export default function SessionHistory(props: SessionHistoryProps): JSX.Element {
	function relTime(ts: number): string {
		const diff = Date.now() - ts
		if (diff < 60_000) return 'just now'
		const m = Math.floor(diff / 60_000)
		if (m < 60) return `${m}m ago`
		const h = Math.floor(m / 60)
		if (h < 24) return `${h}h ago`
		return `${Math.floor(h / 24)}d ago`
	}

	return (
		<GlassCard class="p-4">
			<div class="flex items-center justify-between gap-3 mb-2 flex-wrap">
				<p class="text-sm font-medium flex items-center gap-2">
					<History class="size-4 text-primary" aria-hidden="true" /> Session history
				</p>
				<span class="text-[12px] text-muted-foreground tabular">{props.records.length} logged</span>
			</div>

			<Show
				when={props.records.length === 0}
				fallback={
					// Long-list rule: the history scrolls in its own capped container.
					<div class="max-h-96 overflow-y-auto scroll-thin divide-y divide-border/40">
						<For each={props.records}>
							{(r) => (
								<div class="flex items-center gap-3 py-2.5">
									<span class="shrink-0 rounded-full bg-white/5 px-2.5 py-0.5 text-[12px] font-medium text-muted-foreground whitespace-nowrap">
										{r.kind === 'break' ? 'Break' : MODE_LABELS[r.mode]}
									</span>
									<span class="w-12 shrink-0 text-right text-sm tabular">{r.actualMin}m</span>
									<Show
										when={r.completed}
										fallback={<span class="text-[12px] text-muted-foreground">{r.kind === 'break' ? 'skipped' : 'partial'}</span>}
									>
										<span class="flex items-center gap-1 text-white/80" aria-label="completed">
											<Check class="size-3.5" aria-hidden="true" />
										</span>
									</Show>
									<span class="ml-auto text-[12px] text-muted-foreground whitespace-nowrap">{relTime(r.endedAt)}</span>
								</div>
							)}
						</For>
					</div>
				}
			>
				<div class="py-10">
					<EmptyState title="No sessions yet" hint="Your first block logs here — pick a mode and press start." icon={<History class="size-6" aria-hidden="true" />} />
				</div>
			</Show>
		</GlassCard>
	)
}
