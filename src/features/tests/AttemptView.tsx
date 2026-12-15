// ============================================================================
// AttemptView — the exam engine UI (S-attempt + S-loading + S-error).
// Presentational child of /tests: ALL attempt state (questions, idx, answers,
// marked, visited, secondsLeft, saved, palette) is hoisted in the page like
// legacy; this component renders the three sub-states and talks back through
// callbacks. Timer runs during loading/error too (it starts at startAttempt).
//
// Sub-states (mandatory — the historical "Question 1 of 0" bug):
//   questions === null        → S-loading (full-paper skeleton, Task 47 spec)
//   questions.length === 0    → S-error ("Couldn't load the paper" + Retry;
//                               if the clock expired meanwhile the attempt is
//                               discarded — Retry swaps for "Back to tests")
//   otherwise                 → the paper (top bar + question card + palette)
//
// Phone (<lg): palette is a toggleable full-width panel BELOW the card
// (legacy squeezed card + w-64 palette side-by-side into 390px). lg+: docked
// right column, inner scrolls — legacy-true.
// ============================================================================
import { For, Match, Show, Switch } from 'solid-js'
import type { JSX } from '@solidjs/web'
import {
	ArrowLeft, Bookmark, Check, ChevronLeft, ChevronRight,
	CloudOff, CircleCheck, Grid3x3, Send, Timer,
} from '@/components/icons'
import { GlassCard, EmptyState } from '@/components/ui'
import type { Question, TestItem } from '@/data/content/content-types'
import { cn } from '@/lib/utils'

// PORT-NOTE: the `legend` {#snippet} maps to a local component (Solid has no
// snippets); call sites and classes are unchanged.
function Legend(props: { color: string; label: string }): JSX.Element {
	return (
		<span class="flex items-center gap-1.5 text-muted-foreground">
			<span class={cn('size-3 rounded', props.color)}></span> {props.label}
		</span>
	)
}

interface AttemptViewProps {
	test: TestItem
	questions: Question[] | null
	idx: number
	answers: Record<number, number>
	marked: Record<number, boolean>
	visited: Record<number, boolean>
	secondsLeft: number
	saved: boolean
	palette: boolean
	totalSeconds: number
	answeredCount: number
	timeExpired?: boolean
	onExit: () => void
	onTogglePalette: () => void
	onGo: (n: number) => void
	onAnswer: (i: number, oi: number) => void
	onClear: (i: number) => void
	onMark: (i: number) => void
	onRequestSubmit: () => void
	onRetry: () => void
}

export default function AttemptView(props: AttemptViewProps): JSX.Element {
	// Defaulted prop — accessor keeps the read reactive (Svelte: `timeExpired = false`).
	const timeExpired = () => props.timeExpired ?? false

	// Palette status precedence: marked > answered > visited > untouched (legacy).
	function statusOf(i: number): 'answered' | 'marked' | 'visited' | 'untouched' {
		if (props.marked[i]) return 'marked'
		if (props.answers[i] !== undefined) return 'answered'
		if (props.visited[i]) return 'visited'
		return 'untouched'
	}

	return (
		// PORT-NOTE: the if / else-if / else chain maps to Switch/Match (Solid's
		// canonical multi-branch control flow); branches are unchanged.
		<Switch>
			{/* S-loading — full-paper skeleton (Task 47 spec; never a bare spinner) */}
			<Match when={!props.questions}>
				<div class="h-full flex flex-col items-center justify-center gap-4 px-6" role="status" aria-live="polite">
					<span class="sr-only">Assembling your paper from the question bank…</span>
					<div class="w-full max-w-xl rounded-2xl border border-border bg-white/[0.04] p-6" aria-hidden="true">
						<div class="animate-pulse space-y-5">
							<div class="flex items-center justify-between gap-3">
								<div class="h-3 w-24 rounded bg-white/10"></div>
								<div class="h-3 w-16 rounded bg-white/10"></div>
							</div>
							<div class="space-y-2">
								<div class="h-3.5 w-full rounded bg-white/10"></div>
								<div class="h-3.5 w-5/6 rounded bg-white/10"></div>
							</div>
							<div class="space-y-2.5 pt-1">
								<div class="h-10 rounded-xl border border-border bg-white/5"></div>
								<div class="h-10 rounded-xl border border-border bg-white/5"></div>
								<div class="h-10 rounded-xl border border-border bg-white/5"></div>
								<div class="h-10 rounded-xl border border-border bg-white/5"></div>
							</div>
							<div class="flex items-center justify-between pt-1">
								<div class="h-8 w-20 rounded-full bg-white/5"></div>
								<div class="h-8 w-24 rounded-full bg-white/10"></div>
							</div>
						</div>
					</div>
					<p class="text-xs text-muted-foreground flex items-center gap-2">
						<span class="inline-block size-3.5 rounded-full border-2 border-white/20 border-t-white animate-spin" aria-hidden="true"></span>
						Assembling your paper from the question bank…
					</p>
				</div>
			</Match>

			{/* S-error — fetch failed / bank empty. Retry re-runs the fetch effect;
				if the clock ran out while offline, the attempt is discarded honestly. */}
			<Match when={props.questions !== null && props.questions.length === 0}>
				<div class="h-full grid place-items-center p-6">
					<EmptyState
						title="Couldn't load the paper"
						hint={timeExpired()
							? 'The question bank didn\'t respond, and the clock ran out. This attempt has been discarded.'
							: 'The question bank didn\'t respond. Check your connection and try again.'}
						icon={<CloudOff class="size-6" aria-hidden="true" />}
						cta={
							<div class="flex items-center gap-2">
								<Show when={!timeExpired()}>
									<button onClick={() => props.onRetry()} class="rounded-full bg-cream text-cream-foreground px-4 py-2 text-sm font-medium hover:opacity-90 transition-opacity">Retry</button>
								</Show>
								<button onClick={() => props.onExit()} class="rounded-full bg-white/5 border border-border px-4 py-2 text-sm hover:bg-white/10 transition-colors">Back to tests</button>
							</div>
						}
					/>
				</div>
			</Match>

			<Match when={props.questions} keyed>
				{(questions) => {
					// Current question — the paper branch guarantees a valid index.
					const current = () => questions[props.idx]!
					return (
						<div class="h-full flex flex-col">
							{/* Top bar (wraps on phone) */}
							<div class="pb-3 border-b border-border">
								<div class="flex items-center justify-between gap-3 flex-wrap">
									<div class="flex items-center gap-3 min-w-0">
										<button onClick={() => props.onExit()} class="grid place-items-center size-9 rounded-full bg-white/5 border border-border hover:bg-white/10" aria-label="Exit test">
											<ArrowLeft class="size-4" />
										</button>
										<div class="min-w-0">
											<p class="text-sm font-medium truncate">{props.test.name}</p>
											<p class="text-[12px] text-muted-foreground">{questions.length} questions · +4 / −1 marking</p>
										</div>
									</div>
									<div class="flex items-center gap-3">
										{/* Cosmetic session-only autosave (nothing is persisted — keep the
										hint honest so the label can't imply durability). */}
										<span
											class={cn('text-[12px] flex items-center gap-1.5 transition-colors', props.saved ? 'text-white' : 'text-muted-foreground')}
											title="Session only — answers are not kept across a reload"
										>
											<CircleCheck class="size-3.5" /> {props.saved ? 'Auto-saved' : 'Saving...'}
										</span>
										<div
											role="timer"
											class={cn(
												'flex items-center gap-2 rounded-full px-3 py-1.5 tabular font-medium border',
												props.secondsLeft < 300 ? 'bg-white/15 text-white border-white/40 animate-pulse' : 'bg-white/5 border-border'
											)}
										>
											<Timer class="size-4" /> {String(Math.floor(props.secondsLeft / 60)).padStart(2, '0')}:{String(props.secondsLeft % 60).padStart(2, '0')}
										</div>
										{/* PORT-NOTE: boolean aria-pressed uses the string form (same reason
										as the Toggle aria-checked PORT-NOTE — Solid 2 renders a bare
										boolean aria-* as an empty attribute). */}
										<button onClick={() => props.onTogglePalette()} class="grid place-items-center size-9 rounded-full bg-white/5 border border-border hover:bg-white/10 lg:hidden" aria-label="Toggle palette" aria-pressed={props.palette ? 'true' : 'false'}>
											<Grid3x3 class="size-4" />
										</button>
										<button onClick={() => props.onRequestSubmit()} class="flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90">
											<Send class="size-4" /> Submit
										</button>
									</div>
								</div>
								{/* Time-remaining drain bar (upgrade): hairline monochrome track under
								the top bar; brightens under 5 minutes. aria-hidden — the pill +
								discreet announcements carry the information. */}
								<div class="mt-3 h-1 rounded-full bg-white/[0.06] overflow-hidden" aria-hidden="true">
									<div
										class={cn('h-full rounded-full transition-[width] duration-1000 ease-linear', props.secondsLeft < 300 ? 'bg-white' : 'bg-white/60')}
										style={`width: ${props.totalSeconds > 0 ? Math.max(0, (props.secondsLeft / props.totalSeconds) * 100) : 0}%`}
									></div>
								</div>
								<Show when={props.secondsLeft === 300}><span class="sr-only" aria-live="polite">5 minutes remaining</span></Show>
								<Show when={props.secondsLeft === 60}><span class="sr-only" aria-live="polite">1 minute remaining</span></Show>
							</div>

							<div class="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 pt-4 overflow-y-auto lg:overflow-hidden scroll-area">
								{/* Question card */}
								<GlassCard class="flex-1 min-w-0 p-5 flex flex-col lg:min-h-0">
									<div class="flex items-center justify-between mb-4 gap-2">
										<span class="text-sm text-muted-foreground">Question {props.idx + 1} of {questions.length}</span>
										<button
											onClick={() => props.onMark(props.idx)}
											aria-pressed={props.marked[props.idx] ? 'true' : 'false'}
											class={cn(
												'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs border transition-colors',
												props.marked[props.idx] ? 'bg-white/15 text-white border-white/35' : 'bg-white/5 border-border text-muted-foreground hover:text-foreground'
											)}
										>
											<Bookmark class={cn('size-3.5', props.marked[props.idx] && 'fill-current')} /> {props.marked[props.idx] ? 'Marked for review' : 'Mark for review'}
										</button>
									</div>

									<div class="lg:flex-1 lg:overflow-y-auto lg:min-h-0 scroll-area pr-1">
										{/* Double numbering kept deliberately (brief §7.12): the server
										prefixes "Qn. " and the header says "Question n of m" — legacy look. */}
										<p class="text-base leading-relaxed mb-5">{current().text}</p>
										<div class="space-y-2.5 max-w-2xl">
											<For each={current().options}>
												{(opt, oi) => {
													const selected = () => props.answers[props.idx] === oi()
													return (
														<button
															onClick={() => props.onAnswer(props.idx, oi())}
															aria-pressed={selected() ? 'true' : 'false'}
															class={cn(
																'w-full flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all',
																selected() ? 'bg-primary/15 border-primary/40' : 'bg-white/[0.03] border-border hover:bg-white/[0.06]'
															)}
														>
															<span class={cn(
																'grid place-items-center size-7 rounded-full border text-xs font-medium shrink-0',
																selected() ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground'
															)}>
																{String.fromCharCode(65 + oi())}
															</span>
															<span class="text-sm">{opt}</span>
															<Show when={selected()}><Check class="size-4 ml-auto text-primary" /></Show>
														</button>
													)
												}}
											</For>
										</div>
									</div>

									{/* Footer nav */}
									<div class="flex items-center justify-between gap-3 pt-4 mt-2 border-t border-border">
										<button onClick={() => props.onGo(props.idx - 1)} disabled={props.idx === 0} class="flex items-center gap-1.5 rounded-full bg-white/5 border border-border px-4 py-2 text-sm disabled:opacity-40 hover:bg-white/10">
											<ChevronLeft class="size-4" /> Previous
										</button>
										<div class="flex items-center gap-2">
											<button onClick={() => props.onClear(props.idx)} class="rounded-full bg-white/5 border border-border px-4 py-2 text-sm hover:bg-white/10 text-muted-foreground">
												Clear
											</button>
											<button onClick={() => props.onGo(props.idx + 1)} disabled={props.idx === questions.length - 1} class="flex items-center gap-1.5 rounded-full bg-cream text-cream-foreground px-4 py-2 text-sm font-medium disabled:opacity-40">
												Save &amp; Next <ChevronRight class="size-4" />
											</button>
										</div>
									</div>
								</GlassCard>

								{/* Palette (docked right on lg+, toggleable panel below the card on phone) */}
								<Show when={props.palette}>
									<GlassCard class="w-full lg:w-64 shrink-0 p-4 flex flex-col lg:min-h-0">
										<div class="grid grid-cols-2 gap-2 mb-4 text-[12px]">
											<Legend color="bg-primary" label={`Answered ${props.answeredCount}`} />
											<Legend color="bg-white/40" label={`Marked ${Object.values(props.marked).filter(Boolean).length}`} />
											<Legend color="bg-white/25" label="Visited" />
											<Legend color="bg-white/5 border border-border" label="Not visited" />
										</div>
										<div class="lg:flex-1 lg:overflow-y-auto lg:min-h-0 scroll-area">
											<div class="grid grid-cols-5 gap-2">
												<For each={questions}>
													{(_, i) => {
														const st = () => statusOf(i())
														return (
															<button
																onClick={() => props.onGo(i())}
																aria-label={`Question ${i() + 1}${st() === 'untouched' ? ', not visited' : `, ${st()}`}${i() === props.idx ? ', current' : ''}`}
																aria-current={i() === props.idx ? 'true' : undefined}
																class={cn(
																	'aspect-square rounded-lg text-xs font-medium grid place-items-center transition-all',
																	i() === props.idx && 'ring-2 ring-cream ring-offset-2 ring-offset-card',
																	st() === 'answered' && 'bg-primary text-primary-foreground',
																	st() === 'marked' && 'bg-white/30 text-white border border-white/50',
																	st() === 'visited' && 'bg-white/20 text-foreground',
																	st() === 'untouched' && 'bg-white/5 border border-border text-muted-foreground'
																)}
															>
																{i() + 1}
															</button>
														)
													}}
												</For>
											</div>
										</div>
										<button onClick={() => props.onRequestSubmit()} class="mt-4 w-full rounded-xl bg-primary text-primary-foreground py-2.5 text-sm font-medium hover:opacity-90">
											Submit Test
										</button>
									</GlassCard>
								</Show>
							</div>
						</div>
					)
				}}
			</Match>
		</Switch>
	)
}
