// ============================================================================
// /doubts — the peer Q&A forum (Phase C, rebuild #2 per the user's order).
// Ported faithfully from src/lib/_legacy/pages/doubts.svelte, which already
// carried the full Task 48 thread model. Spec: CONTRACT.md + UI-BRIEF.md.
// ============================================================================
// KEPT FROM LEGACY (must-not-lose): filter pills + full-text search (incl.
// reply text/author), vote rail with per-device toggle, thread expansion
// (slide 180ms) with accepted-answer highlight + asker-only Accept,
// inline reply composer (⌘/Ctrl+Enter, 500-char live counter), compose
// modal with subject pills + validation, answerCount = max(seed, replies).
// PORT-NOTE: svelte-sonner's toast.success → toast(msg, { description }).
import { toast } from '@/lib/toast'
// PORT-NOTE: svelte/transition's slide → CSS animation class on the thread
// wrapper below (rulebook: transitions become mount/unmount + app.css classes).
import { For, Show, createMemo, createSignal, untrack } from 'solid-js'
import type { JSX } from '@solidjs/web'
import {
        MessageCircleQuestion, Plus, ArrowBigUp, MessageSquare, CheckCircle2,
        Send, X, Clock, ChevronDown, BadgeCheck, CornerDownRight
} from '@/components/icons'
import { GlassCard, Pill, Avatar, EmptyState, SearchInput } from '@/components/ui'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { cn, timeAgo } from '@/lib/utils'
import type { DoubtItem } from '@/data/content/content-types'

const FILTERS = ['All', 'Unresolved', 'Resolved', 'My Doubts']
const MAX_REPLY = 500

export default function DoubtsPage(): JSX.Element {
        const subjectOptions = createMemo(() => {
                const names = app.subjects.map((s) => s.name)
                return names.length > 0 ? names : ['General']
        })
        // Doubts live in the persisted store: posts, votes, threads and resolves
        // survive reloads and feed the Doubt Destroyer achievement (doubtsAsked).
        const [filter, setFilter] = createSignal('All')
        const [composing, setComposing] = createSignal(false)
        const [draft, setDraft] = createSignal({ text: '', subject: untrack(() => app.subjects[0]?.name ?? 'General') })
        const [query, setQuery] = createSignal('')

        // Task 48 — thread UI state (local, not persisted): which threads are
        // expanded and the in-progress reply text per doubt.
        const [openThreads, setOpenThreads] = createSignal<Record<string, boolean>>({})
        const [replyDrafts, setReplyDrafts] = createSignal<Record<string, string>>({})

        const list = createMemo(() => {
                let l = app.doubts
                if (filter() === 'Unresolved') l = l.filter((d) => !d.resolved)
                if (filter() === 'Resolved') l = l.filter((d) => d.resolved)
                if (filter() === 'My Doubts') l = l.filter((d) => d.mine)
                const q = query().trim().toLowerCase()
                if (q) {
                        l = l.filter(
                                (d) =>
                                        d.text.toLowerCase().includes(q) ||
                                        d.asker.toLowerCase().includes(q) ||
                                        d.subject.toLowerCase().includes(q) ||
                                        (d.replies ?? []).some((r) => r.text.toLowerCase().includes(q) || r.author.toLowerCase().includes(q))
                        )
                }
                return l
        })

        // Seeded rows carry a pre-thread `answers` count; real rows derive it.
        const answerCount = (d: DoubtItem) => Math.max(d.answers, d.replies?.length ?? 0)

        function toggleThread(id: string) {
                setOpenThreads((o) => ({ ...o, [id]: !o[id] }))
        }

        function sendReply(d: DoubtItem) {
                const text = (replyDrafts()[d.id] ?? '').trim()
                if (!text) return
                appStore.getState().replyDoubt(d.id, text)
                setReplyDrafts((r) => ({ ...r, [d.id]: '' }))
                toast('Reply posted', {
                        description: d.mine ? 'Added to your thread.' : 'The asker can now accept your answer.'
                })
        }

        function onReplyKeydown(d: DoubtItem, e: KeyboardEvent) {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        e.preventDefault()
                        sendReply(d)
                }
        }

        function acceptAnswer(d: DoubtItem, replyId: string) {
                appStore.getState().acceptReply(d.id, replyId)
                toast('Answer accepted', { description: 'The doubt is now marked resolved.' })
        }

        function postDoubt() {
                const d = draft()
                if (!d.text.trim()) return
                appStore.getState().addDoubt(d.text, d.subject)
                toast('Doubt posted to the forum', {
                        description: `Doubt Destroyer progress: ${appStore.getState().doubtsAsked}/100 asked`
                })
                setDraft({ text: '', subject: subjectOptions()[0] ?? 'General' })
                setComposing(false)
        }

        return (
                <>
                        <h1 class="sr-only">Doubt Forum</h1>

                        <div class="h-full flex flex-col gap-4">
                                {/* No page header (Task 23) — action right-aligned */}
                                <div class="flex items-center justify-end">
                                        <button onClick={() => setComposing(true)} class="flex items-center gap-2 rounded-full bg-cream text-cream-foreground px-4 py-2 text-sm font-medium hover:opacity-90">
                                                <Plus class="size-4" /> Ask a Doubt
                                        </button>
                                </div>

                                <div class="flex items-center gap-3 flex-wrap">
                                        <div class="flex items-center gap-2">
                                                <For each={FILTERS}>
                                                        {(f) => <Pill active={filter() === f} onclick={() => setFilter(f)}>{f}</Pill>}
                                                </For>
                                        </div>
                                        <SearchInput value={query()} onInput={setQuery} placeholder="Search doubts, askers…" class="w-full sm:w-56 sm:ml-2" />
                                </div>

                                <div class="flex-1 overflow-y-auto scroll-area pr-1">
                                        <Show
                                                when={list().length === 0}
                                                fallback={
                                                        <div class="space-y-2.5">
                                                                <For each={list()}>
                                                                        {(d) => {
                                                                                // PORT-NOTE: the row's {@const replies / replyLen} deriveds become
                                                                                // thunks so they stay reactive inside the row (store rows update
                                                                                // in place via reconcile).
                                                                                const replies = () => d.replies ?? []
                                                                                const replyLen = () => (replyDrafts()[d.id] ?? '').length
                                                                                return (
                                                                                        <GlassCard class="p-4 card-hover hover:bg-white/[0.04] transition-colors">
                                                                                                <div class="flex gap-4">
                                                                                                        <div class="flex flex-col items-center gap-1 shrink-0">
                                                                                                                <button
                                                                                                                        onClick={() => appStore.getState().voteDoubt(d.id)}
                                                                                                                        class={cn(
                                                                                                                                'grid place-items-center size-9 rounded-lg border transition-colors',
                                                                                                                                app.votedDoubts[d.id] ? 'bg-primary/15 border-primary/40 text-primary' : 'bg-white/5 border-border text-muted-foreground hover:text-foreground'
                                                                                                                        )}
                                                                                                                        aria-label="Upvote"
                                                                                                                        aria-pressed={app.votedDoubts[d.id] ? 'true' : 'false'}
                                                                                                                >
                                                                                                                        <ArrowBigUp class={cn('size-5', app.votedDoubts[d.id] && 'fill-current')} />
                                                                                                                </button>
                                                                                                                <span class="text-xs tabular">{d.upvotes}</span>
                                                                                                        </div>
                                                                                                        <div class="min-w-0 flex-1">
                                                                                                                <p class="text-sm leading-relaxed">{d.text}</p>
                                                                                                                <div class="flex items-center gap-3 mt-3 flex-wrap text-[12px] text-muted-foreground">
                                                                                                                        <span class="flex items-center gap-1.5"><Avatar name={d.asker} size={20} /> {d.asker}<Show when={d.mine}><span class="rounded-full bg-white/10 px-1.5 py-px text-[12px] text-white/80">Yours</span></Show></span>
                                                                                                                        <span class="rounded-full bg-primary/15 text-primary px-2 py-0.5">{d.subject}</span>
                                                                                                                        {/* answers chip → thread toggle (Task 48) */}
                                                                                                                        <button
                                                                                                                                onClick={() => toggleThread(d.id)}
                                                                                                                                class={cn(
                                                                                                                                        'flex items-center gap-1 -mx-1 rounded-full px-1.5 py-0.5 transition-colors hover:text-foreground hover:bg-white/5',
                                                                                                                                        openThreads()[d.id] && 'text-foreground'
                                                                                                                                )}
                                                                                                                                aria-expanded={openThreads()[d.id] ? 'true' : 'false'}
                                                                                                                                aria-controls={`thread-${d.id}`}
                                                                                                                        >
                                                                                                                                <MessageSquare class="size-3" /> {answerCount(d)} {answerCount(d) === 1 ? 'answer' : 'answers'}
                                                                                                                                <ChevronDown class={cn('size-3 transition-transform duration-200', openThreads()[d.id] && 'rotate-180')} />
                                                                                                                        </button>
                                                                                                                        <span class="flex items-center gap-1"><Clock class="size-3" /> {d.hoursAgo === 0 ? 'just now' : `${d.hoursAgo}h ago`}</span>
                                                                                                                        <Show
                                                                                                                                when={d.resolved}
                                                                                                                                fallback={
                                                                                                                                        <Show when={d.mine}>
                                                                                                                                                <button
                                                                                                                                                        onClick={() => appStore.getState().toggleDoubtResolved(d.id)}
                                                                                                                                                        class="ml-auto flex items-center gap-1 rounded-full bg-white/5 border border-border px-2.5 py-1 text-[12px] text-muted-foreground hover:text-foreground hover:border-white/25 transition-colors"
                                                                                                                                                >
                                                                                                                                                        <CheckCircle2 class="size-3.5" /> Mark resolved
                                                                                                                                                </button>
                                                                                                                                        </Show>
                                                                                                                                }
                                                                                                                        >
                                                                                                                                <span class="flex items-center gap-1 text-white ml-auto"><CheckCircle2 class="size-3.5" /> Resolved</span>
                                                                                                                        </Show>
                                                                                                                </div>
                                                                                                        </div>
                                                                                                </div>

                                                                                                {/* Thread (Task 48): replies + inline composer */}
                                                                                                {/* PORT-NOTE: transition:slide={{ duration: 180 }} → the app's
                                                                                                                fadeUp keyframes at the original 180ms duration. */}
                                                                                                <Show when={openThreads()[d.id]}>
                                                                                                        <div id={`thread-${d.id}`} class="mt-4 pt-4 border-t border-border/60 space-y-2.5 animate-[fadeUp_0.18s_ease]">
                                                                                                                <Show
                                                                                                                        when={replies().length === 0}
                                                                                                                        fallback={
                                                                                                                                <For each={replies()}>
                                                                                                                                        {(r) => (
                                                                                                                                                <div class={cn(
                                                                                                                                                        'rounded-xl border p-3 transition-colors',
                                                                                                                                                        d.acceptedReplyId === r.id ? 'border-primary/40 bg-primary/[0.06]' : 'border-border bg-white/[0.03]'
                                                                                                                                                )}>
                                                                                                                                                        <div class="flex items-center gap-2 text-[12px] text-muted-foreground">
                                                                                                                                                                <Avatar name={r.author} size={18} />
                                                                                                                                                                <span class="font-medium text-foreground/90">{r.author}</span>
                                                                                                                                                                <Show when={r.mine}><span class="rounded-full bg-white/10 px-1.5 py-px text-[12px] text-white/80">Yours</span></Show>
                                                                                                                                                                <span class="tabular">{timeAgo(r.at)}</span>
                                                                                                                                                                <Show
                                                                                                                                                                        when={d.acceptedReplyId === r.id}
                                                                                                                                                                        fallback={
                                                                                                                                                                                <Show when={d.mine && !d.acceptedReplyId}>
                                                                                                                                                                                        <button
                                                                                                                                                                                                onClick={() => acceptAnswer(d, r.id)}
                                                                                                                                                                                                class="ml-auto flex items-center gap-1 rounded-full bg-white/5 border border-border px-2 py-0.5 text-[12px] text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors"
                                                                                                                                                                                        >
                                                                                                                                                                                                <CheckCircle2 class="size-3" aria-hidden="true" /> Accept
                                                                                                                                                                                        </button>
                                                                                                                                                                                </Show>
                                                                                                                                                                        }
                                                                                                                                                                >
                                                                                                                                                                        <span class="ml-auto flex items-center gap-1 text-primary font-medium"><BadgeCheck class="size-3.5" aria-hidden="true" /> Accepted answer</span>
                                                                                                                                                                </Show>
                                                                                                                                                        </div>
                                                                                                                                                        <p class="text-[13px] leading-relaxed mt-1.5">{r.text}</p>
                                                                                                                                                </div>
                                                                                                                                        )}
                                                                                                                                </For>
                                                                                                                        }
                                                                                                                >
                                                                                                                        <p class="text-xs text-muted-foreground flex items-center gap-1.5">
                                                                                                                                <CornerDownRight class="size-3.5" aria-hidden="true" />
                                                                                                                                No answers yet — share what you know.
                                                                                                                        </p>
                                                                                                                </Show>

                                                                                                                {/* inline reply composer */}
                                                                                                                <div class="flex items-end gap-2 pt-1">
                                                                                                                        <div class="flex-1 min-w-0">
                                                                                                                                <textarea
                                                                                                                                        id={`reply-box-${d.id}`}
                                                                                                                                        rows={2}
                                                                                                                                        maxlength={MAX_REPLY}
                                                                                                                                        value={replyDrafts()[d.id] ?? ''}
                                                                                                                                        onInput={(e) => setReplyDrafts((r) => ({ ...r, [d.id]: e.currentTarget.value }))}
                                                                                                                                        onKeyDown={(e) => onReplyKeydown(d, e)}
                                                                                                                                        placeholder="Write a helpful answer…"
                                                                                                                                        aria-label={`Reply to ${d.asker}'s doubt`}
                                                                                                                                        class="w-full resize-none rounded-xl bg-white/5 border border-border p-2.5 text-[13px] outline-none focus:border-white/25 scroll-area"
                                                                                                                                ></textarea>
                                                                                                                                <div class="flex items-center justify-between mt-1 text-[12px] text-muted-foreground">
                                                                                                                                        <span class="hidden sm:inline">⌘/Ctrl + Enter to post</span>
                                                                                                                                        <Show when={replyLen() > 420}>
                                                                                                                                                <span class={cn('ml-auto tabular', replyLen() >= MAX_REPLY && 'text-destructive')}>
                                                                                                                                                        {replyLen() >= MAX_REPLY ? 'Limit reached' : `${MAX_REPLY - replyLen()} characters left`}
                                                                                                                                                </span>
                                                                                                                                        </Show>
                                                                                                                                </div>
                                                                                                                        </div>
                                                                                                                        <button
                                                                                                                                onClick={() => sendReply(d)}
                                                                                                                                disabled={!(replyDrafts()[d.id] ?? '').trim()}
                                                                                                                                class="grid place-items-center size-9 rounded-full bg-cream text-cream-foreground disabled:opacity-40 hover:opacity-90 transition-opacity shrink-0"
                                                                                                                                aria-label="Post reply"
                                                                                                                        >
                                                                                                                                <Send class="size-4" aria-hidden="true" />
                                                                                                                        </button>
                                                                                                                </div>
                                                                                                        </div>
                                                                                                </Show>
                                                                                        </GlassCard>
                                                                                )
                                                                        }}
                                                                </For>
                                                        </div>
                                                }
                                        >
                                                <EmptyState
                                                        title={query().trim() ? 'No doubts match' : 'No doubts here'}
                                                        hint={query().trim() ? `Nothing matches “${query().trim()}” in this filter.` : 'Be the first to ask a question.'}
                                                        icon={<MessageCircleQuestion class="size-6" />}
                                                />
                                        </Show>
                                </div>

                                {/* Compose modal */}
                                <Show when={composing()}>
                                        <div class="fixed inset-0 z-[80] grid place-items-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setComposing(false)} role="presentation">
                                                <GlassCard strong class="w-full max-w-lg p-5" onClick={(e) => e.stopPropagation()}>
                                                        <div class="flex items-center justify-between mb-4">
                                                                <p class="text-lg font-medium">Ask a Doubt</p>
                                                                <button onClick={() => setComposing(false)} class="grid place-items-center size-8 rounded-full bg-white/5 hover:bg-white/10" aria-label="Close">
                                                                        <X class="size-4" />
                                                                </button>
                                                        </div>
                                                        <div class="flex items-center gap-2 flex-wrap mb-3">
                                                                <span class="text-xs text-muted-foreground">Subject</span>
                                                                <For each={subjectOptions()}>
                                                                        {(s) => <Pill active={draft().subject === s} onclick={() => setDraft((d) => ({ ...d, subject: s }))}>{s}</Pill>}
                                                                </For>
                                                        </div>
                                                        {/* svelte-ignore a11y_autofocus */}
                                                        <textarea
                                                                value={draft().text}
                                                                onInput={(e) => setDraft((d) => ({ ...d, text: e.currentTarget.value }))}
                                                                autofocus
                                                                placeholder="Describe your doubt clearly. Mention the chapter and what you've tried..."
                                                                class="w-full h-32 resize-none rounded-xl bg-white/5 border border-border p-3 text-sm outline-none focus:border-white/25 scroll-area"
                                                        ></textarea>
                                                        <div class="flex items-center justify-end gap-2 mt-4">
                                                                <button onClick={() => setComposing(false)} class="rounded-full bg-white/5 border border-border px-4 py-2 text-sm hover:bg-white/10">Cancel</button>
                                                                <button onClick={postDoubt} disabled={!draft().text.trim()} class="flex items-center gap-2 rounded-full bg-cream text-cream-foreground px-4 py-2 text-sm font-medium disabled:opacity-40">
                                                                        <Send class="size-4" /> Post Doubt
                                                                </button>
                                                        </div>
                                                </GlassCard>
                                        </div>
                                </Show>
                        </div>
                </>
        )
}
