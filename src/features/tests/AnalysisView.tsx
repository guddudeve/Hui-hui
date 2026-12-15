// ============================================================================
// AnalysisView — S-analysis: subject breakdown + per-question review.
// Two entry modes (legacy-true):
//   • live (result present)     → real per-question counts + review with
//                                 correct/you/skipped pills and explanations
//   • synthesized (history row) → DERIVED-FAKE subject numbers seeded from
//                                 the row's score; labeled honestly below
//                                 (brief §3.7 open question) + an EmptyState
//                                 explaining why there is no review.
// ============================================================================
import { For, Show, createMemo } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { ArrowLeft, BarChart3, Check, CircleDot, X } from '@/components/icons'
import { GlassCard, ProgressRing, EmptyState } from '@/components/ui'
import { cn } from '@/lib/utils'
import { app } from '@/state/store.solid'
import type { HistoryRow } from '@/state/store'
import type { ResultData } from '@/features/tests/types'

// PORT-NOTE: the `bar` {#snippet} maps to a local component (Solid has no
// snippets); call sites and classes are unchanged.
function Bar(props: { label: string; value: number; total: number; color: string }): JSX.Element {
	const bpct = createMemo(() => (props.total ? (props.value / props.total) * 100 : 0))
	return (
		<div class="flex items-center gap-2">
			<span class="w-12 text-muted-foreground">{props.label}</span>
			<span class="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
				<span class={cn('block h-full rounded-full', props.color)} style={`width: ${bpct()}%`}></span>
			</span>
			<span class="w-4 text-right tabular">{props.value}</span>
		</div>
	)
}

interface AnalysisViewProps {
	result: ResultData | null
	row: HistoryRow | null
	onBack: () => void
}

export default function AnalysisView(props: AnalysisViewProps): JSX.Element {
	const breakdown = createMemo(() => {
		const r = props.result
		if (r) {
			const subjects = Array.from(new Set(r.questions.map((q) => q.subject)))
			return subjects.map((sub) => {
				const qs = r.questions.map((q, i) => ({ q, i })).filter(({ q }) => q.subject === sub)
				const correct = qs.filter(({ i, q }) => r.answers[i] === q.correctIndex).length
				const wrong = qs.filter(({ i, q }) => r.answers[i] !== undefined && r.answers[i] !== q.correctIndex).length
				return { sub, total: qs.length, correct, wrong, unattempted: qs.length - correct - wrong }
			})
		}
		const fallbackSubjects =
			app.subjects.length > 0 ? app.subjects.slice(0, 4).map((s) => s.name) : ['General']
		const seed = props.row ? props.row.score : 150
		return fallbackSubjects.map((sub, k) => {
			const total = 10
			const correct = Math.max(2, Math.round((seed / 300) * 10) - k)
			const wrong = Math.min(total - correct, 2 + k)
			return { sub, total, correct, wrong, unattempted: total - correct - wrong }
		})
	})

	return (
		<div class="h-full overflow-y-auto scroll-area">
			<div class="max-w-5xl mx-auto flex flex-col gap-4 py-1">
				<div class="flex items-center gap-3">
					<button onClick={() => props.onBack()} class="grid place-items-center size-9 rounded-full bg-white/5 border border-border hover:bg-white/10" aria-label="Back">
						<ArrowLeft class="size-4" />
					</button>
					<p class="text-sm text-muted-foreground">{props.result?.test.name ?? props.row?.name ?? 'Test review'}</p>
				</div>

				<Show when={!props.result}>
					{/* Honest labeling for the synthesized mode (brief §3.7): these bars
					are derived from the final score, not real per-question data. */}
					<p class="text-[12px] text-muted-foreground px-1">
						Estimated split derived from the attempt's final score — a live attempt records real per-question data.
					</p>
				</Show>

				{/* Subject breakdown */}
				<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
					<For each={breakdown()}>
						{(b) => {
							const bacc = () => (b.correct + b.wrong > 0 ? (b.correct / (b.correct + b.wrong)) * 100 : 0)
							return (
								<GlassCard class="p-4">
									<div class="flex items-center justify-between mb-3">
										<span class="text-sm font-medium">{b.sub}</span>
										<span class="text-xs text-muted-foreground">{b.correct}/{b.total}</span>
									</div>
									<div class="flex items-center gap-4">
										<ProgressRing value={bacc() / 100} size={64} stroke={6} valueClass="text-primary">
											<span class="text-xs tabular">{bacc().toFixed(0)}%</span>
										</ProgressRing>
										<div class="flex-1 space-y-1.5 text-[12px]">
											<Bar label="Correct" value={b.correct} total={b.total} color="bg-white" />
											<Bar label="Wrong" value={b.wrong} total={b.total} color="bg-white/30" />
											<Bar label="Skipped" value={b.unattempted} total={b.total} color="bg-white/25" />
										</div>
									</div>
								</GlassCard>
							)
						}}
					</For>
				</div>

				{/* Per-question review (live mode only — history rows carry no questions) */}
				<Show when={props.result} keyed>
					{(r) => (
						<GlassCard class="p-4">
							<p class="text-sm font-medium mb-3">Question-by-question review</p>
							<div class="space-y-2.5">
								<For each={r.questions}>
									{(q, i) => {
										const userAns = () => r.answers[i()]
										const isCorrect = () => userAns() === q.correctIndex
										const attempted = () => userAns() !== undefined
										return (
											<div class="rounded-xl border border-border bg-white/[0.02] p-3.5">
												<div class="flex items-start gap-3">
													<span class={cn(
														'grid place-items-center size-6 rounded-full shrink-0 mt-0.5',
														!attempted() ? 'bg-white/10 text-muted-foreground' : isCorrect() ? 'bg-white/15 text-white' : 'bg-white/5 text-white/50'
													)}>
														<Show when={!attempted()} fallback={
															<Show when={isCorrect()} fallback={<X class="size-3.5" />}>
																<Check class="size-3.5" />
															</Show>
														}>
															<CircleDot class="size-3.5" />
														</Show>
													</span>
													<div class="min-w-0 flex-1">
														<p class="text-sm">{q.text}</p>
														<div class="mt-2 flex flex-wrap gap-2 text-[12px]">
															<span class="rounded-full bg-white/15 text-white px-2 py-0.5">
																Correct: {String.fromCharCode(65 + q.correctIndex)}
															</span>
															<Show when={attempted() && !isCorrect()}>
																<span class="rounded-full bg-white/10 text-white/50 px-2 py-0.5">
																	You: {String.fromCharCode(65 + userAns()!)}
																</span>
															</Show>
															<Show when={!attempted()}><span class="rounded-full bg-white/5 text-muted-foreground px-2 py-0.5">Skipped</span></Show>
															<span class="rounded-full bg-white/5 text-muted-foreground px-2 py-0.5">{q.subject}</span>
														</div>
														<p class="mt-2 text-xs text-muted-foreground leading-relaxed">
															<span class="text-foreground font-medium">Solution: </span>{q.explanation}
														</p>
													</div>
												</div>
											</div>
										)
									}}
								</For>
							</div>
						</GlassCard>
					)}
				</Show>

				<Show when={!props.result}>
					<EmptyState title="Subject-level analysis" hint="Per-question solutions are available right after you attempt a test live." icon={<BarChart3 class="size-6" />} />
				</Show>
			</div>
		</div>
	)
}
