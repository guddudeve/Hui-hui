// ============================================================================
// /syllabus — the Syllabus Tracker (Phase D, rebuild #3 per the user's order).
// Ported faithfully from src/lib/_legacy/pages/syllabus.svelte. Spec:
// CONTRACT.md + UI-BRIEF.md.
// ============================================================================
// KEPT FROM LEGACY: per-subject pills with icons, chapter accordion with
// per-chapter ProgressRing, lecture rows (done / in-progress % / todo
// states) that open the theater, Task 43 search (chapter-title hits stay
// collapsed; lecture/instructor hits force the chapter open and filter its
// lectures), overall ProgressRing + done/total, CSV export.
// PORT-NOTE: svelte-sonner's toast.success → toast(msg, { description }).
import { toast } from '@/lib/toast'
import { Atom, FlaskConical, Sigma, Dna, Cpu, BookOpen, ChevronDown, Check, Circle, PlayCircle, Clock, Download, Plus, X } from '@/components/icons'
import { For, Show, createEffect, createMemo, createSignal, untrack } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { GlassCard, ProgressRing, SearchInput } from '@/components/ui'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import type { Chapter, SubjectId } from '@/data/content/content-types'
import { cn } from '@/lib/utils'
import type { IconComponent } from '@/lib/icon-type'

export default function SyllabusPage(): JSX.Element {
        const ICONS: Record<string, IconComponent> = { Atom, FlaskConical, Sigma, Dna, Cpu, BookOpen }

        const [subject, setSubject] = createSignal<SubjectId>(untrack(() => app.subjects[0]?.id ?? 'physics'))
        const [openChapter, setOpenChapter] = createSignal<string | null>(null)

        createEffect(
                () => app.subjects,
                (list) => {
                        const current = untrack(() => subject())
                        if (list.length > 0 && !list.some((s) => s.id === current)) {
                                setSubject(list[0]!.id)
                                setOpenChapter(null)
                        }
                },
        )
        // Inline curriculum builder (add subjects, custom topics, and chapters right on /syllabus)
        const [editorOpen, setEditorOpen] = createSignal(false)
        const [newSubjectName, setNewSubjectName] = createSignal('')
        const [newSubjectTopics, setNewSubjectTopics] = createSignal('')
        const [newChapterTitle, setNewChapterTitle] = createSignal('')

        const showEditor = createMemo(() => editorOpen() || (!app.onboardingDone && app.onboardingStep === 1))

        function handleAddSubject() {
                const name = newSubjectName().trim()
                if (!name) return
                const topics = newSubjectTopics()
                        .split(',')
                        .map((t) => t.trim())
                        .filter(Boolean)
                const created = appStore.getState().addCustomSubjectToCatalog(name, topics)
                if (created) {
                        setSubject(created.id)
                        setOpenChapter(null)
                        setNewSubjectName('')
                        setNewSubjectTopics('')
                        toast('Subject added', { description: `${created.name} added to your syllabus and skill tree.` })
                }
        }

        function handleAddChapter() {
                const title = newChapterTitle().trim()
                if (!title) return
                appStore.getState().addChapterToSubject(subject(), title)
                setNewChapterTitle('')
                toast('Chapter added', { description: `"${title}" added to ${app.subjects.find((s) => s.id === subject())?.name ?? 'subject'}.` })
        }

        function handleRemoveSubject(id: SubjectId, name: string) {
                if (app.subjects.length <= 1) return
                appStore.getState().removeSubjectFromCatalog(id)
                toast('Subject removed', { description: `${name} removed from active syllabus.` })
        }

        // Syllabus search (Task 43): filters the chapter accordion of the active
        // subject; chapters that matched only via lecture titles auto-expand and
        // show just the matching lectures. Chapter-title matches stay collapsed.
        const [query, setQuery] = createSignal('')

        const subjectChapters = createMemo(() => app.chapters.filter((c) => c.subjectId === subject()))

        const lectureHit = (videoTitle: string, instructor: string, q: string) =>
                videoTitle.toLowerCase().includes(q) || instructor.toLowerCase().includes(q)

        const searching = createMemo(() => query().trim().length > 0)
        const q = createMemo(() => query().trim().toLowerCase())

        // Visible chapters while searching: chapter-title hits OR any lecture hit
        const visibleChapters = createMemo(() => {
                if (!searching()) return subjectChapters()
                return subjectChapters().filter(
                        (c) =>
                                c.title.toLowerCase().includes(q()) ||
                                app.videos.some((v) => v.chapterId === c.id && lectureHit(v.title, v.instructor, q()))
                )
        })

        // Lectures to render inside a chapter row while searching
        function lecturesFor(chapterId: string, chapterTitle: string) {
                const vids = app.videos.filter((v) => v.chapterId === chapterId)
                if (!searching()) return vids
                if (chapterTitle.toLowerCase().includes(q())) return vids // chapter-level hit → keep the full list
                return vids.filter((v) => lectureHit(v.title, v.instructor, q()))
        }

        // A chapter row is force-opened while searching when the hit came from
        // its lectures (the user needs to SEE them); pure title hits stay closed.
        function autoOpen(chapterId: string, chapterTitle: string) {
                if (!searching()) return openChapter() === chapterId
                if (chapterTitle.toLowerCase().includes(q())) return openChapter() === chapterId
                return app.videos.some((v) => v.chapterId === chapterId && lectureHit(v.title, v.instructor, q()))
        }

        function chapterStats(cid: string) {
                const vids = app.videos.filter((v) => v.chapterId === cid)
                const done = vids.filter((v) => app.videoProgress[v.id]?.completed).length
                return { total: vids.length, done, pct: vids.length ? done / vids.length : 0 }
        }

        const overall = createMemo(() => {
                const vids = app.videos.filter((v) => v.subjectId === subject())
                const done = vids.filter((v) => app.videoProgress[v.id]?.completed).length
                return { total: vids.length, done, pct: vids.length ? done / vids.length : 0 }
        })

        // Export the active subject's chapter-by-chapter progress as CSV
        function exportCsv() {
                const sub = app.subjects.find((s) => s.id === subject())
                const rows = [
                        ['Chapter', 'Title', 'Topics Done', 'Topics Total', 'Completion %', 'Duration (min)'],
                        ...subjectChapters().map((c) => {
                                const st = chapterStats(c.id)
                                return [String(c.number), c.title, String(st.done), String(st.total), `${Math.round(st.pct * 100)}%`, String(c.durationMin)]
                        }),
                        [],
                        ['TOTAL', sub?.name ?? subject(), String(overall().done), String(overall().total), `${Math.round(overall().pct * 100)}%`, ''],
                ]
                const csv = rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = `${subject()}-syllabus-progress.csv`
                a.click()
                URL.revokeObjectURL(url)
                toast('Syllabus exported', { description: `${sub?.name} progress saved as CSV.` })
        }

        // PORT-NOTE: the {#each} row's {@const st / open / vids} deriveds become a
        // local component with thunks so they stay reactive (search + accordion).
        function ChapterRow(props: { c: Chapter }): JSX.Element {
                const st = () => chapterStats(props.c.id)
                const open = () => autoOpen(props.c.id, props.c.title)
                const vids = () => lecturesFor(props.c.id, props.c.title)

                return (
                        <div class="rounded-xl border border-border overflow-hidden bg-white/[0.02]">
                                <button
                                        onClick={() => { setOpenChapter((oc) => (oc === props.c.id ? null : props.c.id)) }}
                                        class="w-full flex items-center gap-3 p-3 hover:bg-white/[0.04] text-left"
                                        aria-expanded={open() ? 'true' : 'false'}
                                >
                                        <ProgressRing value={st().pct} size={40} stroke={4} valueClass={st().pct === 1 ? 'text-white' : 'text-primary'}>
                                                <Show when={st().pct === 1} fallback={<span class="text-[12px] tabular">{Math.round(st().pct * 100)}</span>}>
                                                        <Check class="size-4 text-white" />
                                                </Show>
                                        </ProgressRing>
                                        <div class="min-w-0 flex-1">
                                                <p class="text-sm font-medium truncate">{props.c.number}. {props.c.title}</p>
                                                <p class="text-[12px] text-muted-foreground flex items-center gap-2">
                                                        <span>{searching() ? `${vids().length} matching` : `${st().done}/${st().total} topics`}</span>
                                                        <span class="flex items-center gap-1"><Clock class="size-3" /> {props.c.durationMin}m</span>
                                                </p>
                                        </div>
                                        <ChevronDown class={cn('size-4 text-muted-foreground transition-transform', open() && 'rotate-180')} />
                                </button>
                                <Show when={open()}>
                                        <div class="border-t border-border divide-y divide-border/40">
                                                <For each={vids()}>
                                                        {(v) => {
                                                                const p = () => app.videoProgress[v.id]
                                                                return (
                                                                        <button
                                                                                onClick={() => appStore.getState().openTheater(v.id)}
                                                                                class="w-full flex items-center gap-3 px-4 py-2.5 pl-5 hover:bg-white/[0.04] text-left"
                                                                        >
                                                                                <Show
                                                                                        when={p()?.completed}
                                                                                        fallback={
                                                                                                <Show when={p() && p()!.fraction > 0} fallback={<Circle class="size-4 text-muted-foreground shrink-0" />}>
                                                                                                        <PlayCircle class="size-4 text-primary shrink-0" />
                                                                                                </Show>
                                                                                        }
                                                                                >
                                                                                        <Check class="size-4 text-white shrink-0" />
                                                                                </Show>
                                                                                <span class="text-sm flex-1 min-w-0 truncate">{v.title}</span>
                                                                                <Show when={p() && p()!.fraction > 0 && !p()?.completed}>
                                                                                        <span class="text-[12px] text-primary">{Math.round(p()!.fraction * 100)}%</span>
                                                                                </Show>
                                                                                <span class="text-[12px] text-muted-foreground">{v.instructor}</span>
                                                                        </button>
                                                                )
                                                        }}
                                                </For>
                                        </div>
                                </Show>
                        </div>
                )
        }

        return (
                <>
                        <h1 class="sr-only">Syllabus Tracker</h1>

                        <div class="h-full flex flex-col gap-4">
                                {/* No page header (Task 23) — controls right-aligned */}
                                <div class="flex items-center justify-between flex-wrap gap-3">
                                        <button
                                                type="button"
                                                onClick={() => setEditorOpen(!editorOpen())}
                                                class={cn(
                                                        'flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors',
                                                        showEditor()
                                                                ? 'bg-primary text-primary-foreground border-transparent'
                                                                : 'bg-white/5 border-border hover:bg-white/10',
                                                )}
                                        >
                                                <Plus class="size-3.5" aria-hidden="true" />
                                                <span>{showEditor() ? 'Hide subject builder' : 'Add subjects & chapters'}</span>
                                        </button>

                                        <div class="flex items-center gap-3 ml-auto">
                                                <button
                                                        onClick={exportCsv}
                                                        class="flex items-center gap-2 rounded-full bg-white/5 border border-border px-4 py-2 text-xs hover:bg-white/10"
                                                        aria-label={`Export ${subject()} progress as CSV`}
                                                >
                                                        <Download class="size-3.5" /> Export CSV
                                                </button>
                                                <ProgressRing value={overall().pct} size={48} stroke={5} valueClass="text-primary">
                                                        <span class="text-[12px] tabular">{Math.round(overall().pct * 100)}%</span>
                                                </ProgressRing>
                                                <div class="text-sm">
                                                        <p class="tabular">{overall().done}/{overall().total}</p>
                                                        <p class="text-[12px] text-muted-foreground">topics done</p>
                                                </div>
                                        </div>
                                </div>

                                <Show when={showEditor()}>
                                        <GlassCard data-guide="syllabus-editor" class="p-4 flex flex-col gap-3">
                                                <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                                                        <label class="md:col-span-4 block">
                                                                <span class="block text-[11.5px] uppercase tracking-wide text-muted-foreground mb-1">
                                                                        New subject name
                                                                </span>
                                                                <input
                                                                        value={newSubjectName()}
                                                                        onInput={(e) => setNewSubjectName(e.currentTarget.value)}
                                                                        onKeyDown={(e) => {
                                                                                if (e.key === 'Enter') {
                                                                                        e.preventDefault()
                                                                                        handleAddSubject()
                                                                                }
                                                                        }}
                                                                        placeholder="e.g. Organic Chemistry, Macroeconomics"
                                                                        class="w-full rounded-xl border border-border bg-white/5 px-3 py-2 text-sm outline-none focus:border-primary/60 placeholder:text-muted-foreground/50"
                                                                />
                                                        </label>
                                                        <label class="md:col-span-6 block">
                                                                <span class="block text-[11.5px] uppercase tracking-wide text-muted-foreground mb-1">
                                                                        Chapters / topics (optional, comma-separated)
                                                                </span>
                                                                <input
                                                                        value={newSubjectTopics()}
                                                                        onInput={(e) => setNewSubjectTopics(e.currentTarget.value)}
                                                                        onKeyDown={(e) => {
                                                                                if (e.key === 'Enter') {
                                                                                        e.preventDefault()
                                                                                        handleAddSubject()
                                                                                }
                                                                        }}
                                                                        placeholder="Leave blank or list topics separated by commas"
                                                                        class="w-full rounded-xl border border-border bg-white/5 px-3 py-2 text-sm outline-none focus:border-primary/60 placeholder:text-muted-foreground/50"
                                                                />
                                                        </label>
                                                        <div class="md:col-span-2 flex justify-end">
                                                                <button
                                                                        type="button"
                                                                        onClick={handleAddSubject}
                                                                        disabled={!newSubjectName().trim()}
                                                                        class="w-full flex items-center justify-center gap-1.5 rounded-xl bg-primary text-primary-foreground px-3.5 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-40 transition-opacity"
                                                                >
                                                                        <Plus class="size-3.5" aria-hidden="true" />
                                                                        <span>Add subject</span>
                                                                </button>
                                                        </div>
                                                </div>

                                                <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
                                                        <input
                                                                value={newChapterTitle()}
                                                                onInput={(e) => setNewChapterTitle(e.currentTarget.value)}
                                                                onKeyDown={(e) => {
                                                                        if (e.key === 'Enter') {
                                                                                e.preventDefault()
                                                                                handleAddChapter()
                                                                        }
                                                                }}
                                                                placeholder={`Add another chapter to ${app.subjects.find((s) => s.id === subject())?.name ?? 'this subject'}…`}
                                                                class="flex-1 min-w-[200px] rounded-xl border border-border bg-white/5 px-3 py-1.5 text-xs sm:text-sm outline-none focus:border-primary/60 placeholder:text-muted-foreground/50"
                                                        />
                                                        <button
                                                                type="button"
                                                                onClick={handleAddChapter}
                                                                disabled={!newChapterTitle().trim()}
                                                                class="rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-border px-3 py-1.5 text-xs font-medium disabled:opacity-40 transition-colors"
                                                        >
                                                                Add chapter
                                                        </button>
                                                </div>
                                        </GlassCard>
                                </Show>

                                <div class="flex items-center gap-3 flex-wrap justify-between">
                                        <div class="flex items-center gap-2 flex-wrap">
                                                <For each={app.subjects}>
                                                        {(s) => {
                                                                // subject rows are static catalog entries — one-time snapshot
                                                                // (untrack marks intent for STRICT_READ_UNTRACKED).
                                                                const Icon = untrack(() => ICONS[s.icon] ?? BookOpen)
                                                                return (
                                                                        <div
                                                                                class={cn(
                                                                                        'inline-flex items-center rounded-full border transition-all',
                                                                                        subject() === s.id ? 'bg-cream text-cream-foreground border-transparent' : 'bg-white/5 border-border text-muted-foreground hover:text-foreground'
                                                                                )}
                                                                        >
                                                                                <button
                                                                                        onClick={() => { setSubject(s.id); setOpenChapter(null) }}
                                                                                        class="flex items-center gap-2 px-3.5 py-2 text-xs font-medium"
                                                                                        aria-pressed={subject() === s.id ? 'true' : 'false'}
                                                                                >
                                                                                        {Icon && <Icon class="size-3.5" />} {s.name}
                                                                                </button>
                                                                                <Show when={showEditor() && app.subjects.length > 1}>
                                                                                        <button
                                                                                                type="button"
                                                                                                onClick={() => handleRemoveSubject(s.id, s.name)}
                                                                                                aria-label={`Remove ${s.name}`}
                                                                                                title={`Remove ${s.name}`}
                                                                                                class={cn(
                                                                                                        'pr-2.5 pl-0.5 py-2 transition-opacity hover:opacity-100 opacity-70',
                                                                                                        subject() === s.id ? 'text-cream-foreground' : 'text-muted-foreground hover:text-foreground',
                                                                                                )}
                                                                                        >
                                                                                                <X class="size-3" aria-hidden="true" />
                                                                                        </button>
                                                                                </Show>
                                                                        </div>
                                                                )
                                                        }}
                                                </For>
                                        </div>
                                        <SearchInput value={query()} onInput={setQuery} placeholder={`Search ${app.subjects.find((s) => s.id === subject())?.name ?? ''} syllabus…`} class="w-full sm:w-60" />
                                </div>

                                <GlassCard class="flex-1 overflow-y-auto scroll-area p-2">
                                        <div class="space-y-1.5">
                                                <Show
                                                        when={searching() && visibleChapters().length === 0}
                                                        fallback={
                                                                <>
                                                                        <Show when={searching()}>
                                                                                <p class="text-[12px] text-muted-foreground px-1 pb-1 tabular">
                                                                                        {visibleChapters().length} of {subjectChapters().length} chapters
                                                                                </p>
                                                                        </Show>
                                                                        <For each={visibleChapters()}>
                                                                                {(c) => <ChapterRow c={c} />}
                                                                        </For>
                                                                </>
                                                        }
                                                >
                                                        <div class="py-10 text-center">
                                                                <p class="text-sm text-muted-foreground">No chapters match “{query().trim()}” in this subject.</p>
                                                                <p class="text-[12px] text-muted-foreground/70 mt-1">Try another subject, or a lecture / instructor name.</p>
                                                        </div>
                                                </Show>
                                        </div>
                                </GlassCard>
                        </div>
                </>
        )
}
