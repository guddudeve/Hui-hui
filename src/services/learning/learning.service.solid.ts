// ============================================================================
// LEARNING SERVICE — the reactive domain service for /learning (spec §11B).
// ----------------------------------------------------------------------------
// UI ← this service ← LearningProviderAdapter (local mock adapters behind the
// SAME interface). All state here is
// a Solid store so pages read it reactively; durability goes through versioned
// storage areas (learning:bookmarks@v1, learning:positions@v1, learning:recency@v1).
//
// The delta-local provider derives from the LIVE store catalog, so its cache is
// re-derived whenever the store's content/progress slices change (the module
// effect below watches them and reloads that one catalog).
// ============================================================================
import {
  createEffect,
  createMemo,
  createRoot,
  createStore,
  flush,
  untrack,
} from 'solid-js'
import type {
  LearningChapter,
  LearningCourse,
  LearningLecture,
  LectureBookmark,
  ProviderDescriptor,
} from '@/api/contracts/entities'
import type { PlayerController } from '@/api/contracts/providers'
import type { ServiceResult } from '@/api/contracts/adapter'
import { DeltaError } from '@/platform/core/errors'
import { logger } from '@/platform/core/logger'
import { storageArea } from '@/platform/core/storage'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { createLocalProvider } from './mock-providers'

const log = logger.scoped('learning-service')

// --- provider registry ---------------------------------------------------------

const deltaLocal = createLocalProvider(() => learning.positions)

/** Registered learning catalog adapters (local catalog only). */
export const providers = [deltaLocal]

export function providerById(id: string) {
  return providers.find((p) => p.descriptor.id === id) ?? null
}

// --- persistence areas ----------------------------------------------------------

const bookmarksArea = storageArea<Record<string, LectureBookmark[]>>('learning:bookmarks', 1)
const positionsArea = storageArea<Record<string, number>>('learning:positions', 1)
const recencyArea = storageArea<Record<string, number>>('learning:recency', 1)

// --- types -----------------------------------------------------------------------

export type CatalogStatus = 'loading' | 'ready' | 'empty' | 'error'

export interface ProviderCatalog {
  courses: LearningCourse[]
  chapters: Record<string, LearningChapter[]>
  lectures: Record<string, LearningLecture[]>
}

export interface ContinuePoint {
  providerId: string
  providerName: string
  courseId: string
  courseTitle: string
  chapterTitle: string
  lectureId: string
  lectureTitle: string
  positionSec: number
}

// --- reactive state ---------------------------------------------------------------

// PORT-NOTE (Solid 2.0-rc): the catalog loader applies these writes in its
// EFFECT phase (legal — writes are sanctioned in the apply phase), so no
// owned-write accommodation is needed.
export const [learning, setLearning] = createStore({
  activeProviderId: 'delta-local',
  activeCourseId: null as string | null,
  activeChapterId: null as string | null,
  activeLectureId: null as string | null,

  /** lectureId → bookmarks, persisted (learning:bookmarks@v1). */
  bookmarks: (bookmarksArea.get() ?? {}) as Record<string, LectureBookmark[]>,
  /** lectureId → last playback position in seconds, persisted (learning:positions@v1). */
  positions: (positionsArea.get() ?? {}) as Record<string, number>,
  /** lectureId → epoch ms of the last position save, persisted (learning:recency@v1). */
  recency: (recencyArea.get() ?? {}) as Record<string, number>,

  /** per-provider catalog cache (rebuilt by loadCatalog). */
  catalogs: {} as Record<string, ProviderCatalog>,
  catalogStatus: {} as Record<string, CatalogStatus>,
  catalogError: {} as Record<string, string>,

  /** most recent resumable lecture across providers, or null. */
  continuePoint: null as ContinuePoint | null,
})

// --- shared formatting ------------------------------------------------------------

/** mm:ss — the workspace's canonical clock (bookmarks, readouts, resume chips). */
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

// --- catalog loaders ----------------------------------------------------------------

export async function loadCatalog(providerId: string): Promise<void> {
  const adapter = providerById(providerId)
  if (!adapter) return
  // Non-destructive refresh: while there is a usable catalog, keep it visible
  // (status stays ready) so a re-derive never unmounts panes mid-session. Only
  // first loads / empty / previously failed loads show the loading state.
  const prev = learning.catalogs[providerId]
  const prevStatus = learning.catalogStatus[providerId]
  const keepPrev = prevStatus === 'ready' && prev !== undefined
  if (!keepPrev) {
    setLearning((d) => {
      d.catalogStatus[providerId] = 'loading'
    })
  }
  setLearning((d) => {
    d.catalogError[providerId] = ''
  })
  try {
    const courses = await adapter.listCourses()
    const chapters: Record<string, LearningChapter[]> = {}
    const lectures: Record<string, LearningLecture[]> = {}
    for (const course of courses) {
      const chs = await adapter.listChapters(course.id)
      chapters[course.id] = chs
      for (const ch of chs) {
        lectures[ch.id] = await adapter.listLectures(ch.id)
      }
    }
    setLearning((d) => {
      d.catalogs[providerId] = { courses, chapters, lectures }
      d.catalogStatus[providerId] = courses.length === 0 ? 'empty' : 'ready'
    })
  } catch (err) {
    // Capability errors and adapter failures land here — the UI renders a quiet
    // inline notice; the page never crashes on a degraded provider. A failed
    // REFRESH keeps the previous catalog instead of destroying the session.
    if (keepPrev && prev) {
      log.warn(`catalog refresh failed for ${providerId} — keeping previous data`, {
        message: err instanceof Error ? err.message : String(err),
      })
    } else {
      const message = err instanceof Error ? err.message : 'Provider catalog failed to load'
      setLearning((d) => {
        d.catalogs[providerId] = { courses: [], chapters: {}, lectures: {} }
        d.catalogStatus[providerId] = 'error'
        d.catalogError[providerId] = message
      })
      log.warn(`catalog load failed for ${providerId}`, { message })
    }
  }
  computeContinue()
}

/** Load once — skips providers that are already loading or have data. */
export async function ensureCatalog(providerId: string): Promise<void> {
  const adapter = providerById(providerId)
  if (!adapter || adapter.descriptor.connection !== 'connected') return
  const status = learning.catalogStatus[providerId]
  if (status === 'loading' || status === 'ready' || status === 'empty') return
  await loadCatalog(providerId)
}

/** ServiceResult view over the cache — the page renders its four states from this. */
export function catalogResult(providerId: string): ServiceResult<ProviderCatalog> {
  const status = learning.catalogStatus[providerId]
  const data = learning.catalogs[providerId]
  if (data && (status === 'ready' || status === 'empty')) return { status, data }
  if (status === 'error') {
    return {
      status: 'error',
      error: new DeltaError('CAPABILITY', learning.catalogError[providerId] || 'Provider unavailable'),
    }
  }
  return { status: 'loading' }
}

// The delta-local catalog derives from LIVE store data — re-derive it whenever
// the content or progress slices change. (The module effect runs under
// createRoot so the service keeps no component ties.)
const localStamp = createMemo(() => [
  app.videos,
  app.chapters,
  app.subjects,
  app.videoProgress,
  app.contentHydrated,
])

createRoot(() => {
  createEffect(
    () => localStamp(),
    () => {
      // The loader's synchronous prefix reads catalogs/catalogStatus and then
      // WRITES them — untracked, because those writes would invalidate this
      // effect (the fresh catalog object written each pass re-triggers the read
      // → an infinite async loop that froze the page). Only localStamp may be
      // a dependency of this effect.
      untrack(() => {
        void loadCatalog('delta-local')
      })
    },
  )
})

// --- selection actions ---------------------------------------------------------------

export async function setActiveProvider(id: string): Promise<void> {
  setLearning((d) => {
    d.activeProviderId = id
    d.activeCourseId = null
    d.activeChapterId = null
    d.activeLectureId = null
  })
  await ensureCatalog(id)
}

export function selectCourse(providerId: string, courseId: string): void {
  const cat = learning.catalogs[providerId]
  const first = cat?.chapters[courseId]?.[0] ?? null
  const chapterId = first ? first.id : null
  setLearning((d) => {
    d.activeCourseId = courseId
    d.activeLectureId = null
    d.activeChapterId = chapterId
  })
}

export function selectChapter(providerId: string, chapterId: string): void {
  const cat = learning.catalogs[providerId]
  if (!cat) return
  const course = cat.courses.find((c) => (cat.chapters[c.id] ?? []).some((ch) => ch.id === chapterId))
  if (!course) return
  setLearning((d) => {
    d.activeCourseId = course.id
    d.activeChapterId = chapterId
    d.activeLectureId = null
  })
}

export function selectLecture(providerId: string, lectureId: string): void {
  const cat = learning.catalogs[providerId]
  if (!cat) return
  for (const chs of Object.values(cat.chapters)) {
    for (const ch of chs) {
      const lecture = (cat.lectures[ch.id] ?? []).find((l) => l.id === lectureId)
      if (lecture) {
        setLearning((d) => {
          d.activeCourseId = lecture.courseId
          d.activeChapterId = lecture.chapterId
          d.activeLectureId = lecture.id
        })
        return
      }
    }
  }
}

export function clearCourse(): void {
  setLearning((d) => {
    d.activeCourseId = null
    d.activeChapterId = null
    d.activeLectureId = null
  })
}

export function clearLecture(): void {
  setLearning((d) => {
    d.activeLectureId = null
  })
}

// --- player creation ------------------------------------------------------------------

export async function createPlayer(lecture: LearningLecture): Promise<PlayerController | null> {
  const adapter = providerById(lecture.providerId)
  if (!adapter) return null
  try {
    return await adapter.createPlayer(lecture)
  } catch (err) {
    // capability failures must never crash the detail pane
    log.warn(`createPlayer refused for ${lecture.id}`, { message: err instanceof Error ? err.message : String(err) })
    return null
  }
}

// --- playback positions ------------------------------------------------------------------

const MIN_POSITION_SEC = 5 // below this a position is noise, not a resume point

export function savePosition(lectureId: string, sec: number): void {
  const clamped = Math.max(0, Math.floor(sec))
  if (clamped < MIN_POSITION_SEC) {
    if (learning.positions[lectureId] !== undefined || learning.recency[lectureId] !== undefined) {
      // Snapshot before the setter: reads commit on flush, and the persisted
      // areas must see the exact post-write contents (Svelte $state was sync).
      const positions = { ...learning.positions }
      const recency = { ...learning.recency }
      delete positions[lectureId]
      delete recency[lectureId]
      setLearning((d) => {
        delete d.positions[lectureId]
        delete d.recency[lectureId]
      })
      positionsArea.set(positions)
      recencyArea.set(recency)
    }
  } else {
    const now = Date.now()
    const positions = { ...learning.positions, [lectureId]: clamped }
    const recency = { ...learning.recency, [lectureId]: now }
    setLearning((d) => {
      d.positions[lectureId] = clamped
      d.recency[lectureId] = now
    })
    positionsArea.set(positions)
    recencyArea.set(recency)
  }
  computeContinue()
}

// --- bookmarks --------------------------------------------------------------------------

let bookmarkSeq = 0

export function bookmarksFor(lectureId: string): LectureBookmark[] {
  return [...(learning.bookmarks[lectureId] ?? [])].sort((a, b) => a.positionSec - b.positionSec)
}

export function addBookmark(lectureId: string, positionSec: number, label?: string): LectureBookmark | null {
  const lecture = findLectureAnywhere(lectureId)
  const adapter = lecture ? providerById(lecture.providerId) : null
  if (!adapter || !adapter.descriptor.capabilities.bookmarks) return null
  const bm: LectureBookmark = {
    id: `bm-${Date.now().toString(36)}-${(bookmarkSeq++).toString(36)}`,
    lectureId,
    positionSec: Math.max(0, Math.floor(positionSec)),
    label: label && label.trim().length > 0 ? label.trim() : fmtClock(positionSec),
    createdAt: Date.now(),
  }
  const next = [...(learning.bookmarks[lectureId] ?? []), bm]
  const bookmarks = { ...learning.bookmarks, [lectureId]: next }
  setLearning((d) => {
    d.bookmarks[lectureId] = next
  })
  bookmarksArea.set(bookmarks)
  return bm
}

export function removeBookmark(lectureId: string, bookmarkId: string): void {
  const list = learning.bookmarks[lectureId]
  if (!list) return
  const next = list.filter((b) => b.id !== bookmarkId)
  const bookmarks = { ...learning.bookmarks }
  setLearning((d) => {
    if (next.length === 0) delete d.bookmarks[lectureId]
    else d.bookmarks[lectureId] = next
  })
  if (next.length === 0) delete bookmarks[lectureId]
  bookmarksArea.set(bookmarks)
}

// --- local-provider completion flow -----------------------------------------------------

/**
 * Marks a delta-local lecture complete in the live store (local lectures map to
 * store video ids) and logs its study hours — once per completion, deduped via
 * store.videoProgress.completed.
 */
export function completeLocalLecture(lecture: LearningLecture): boolean {
  if (lecture.providerId !== 'delta-local') return false
  const s = appStore.getState()
  if (s.videoProgress[lecture.id]?.completed) return false
  s.markVideoComplete(lecture.id)
  s.addStudyHours(lecture.durationSec / 3600)
  return true
}

// --- continue-where-you-left-off ----------------------------------------------------------

function findLectureAnywhere(lectureId: string): LearningLecture | null {
  for (const cat of Object.values(learning.catalogs)) {
    for (const chs of Object.values(cat.chapters)) {
      for (const ch of chs) {
        const lecture = (cat.lectures[ch.id] ?? []).find((l) => l.id === lectureId)
        if (lecture) return lecture
      }
    }
  }
  return null
}

function resolveAcrossCatalogs(
  lectureId: string,
): { lecture: LearningLecture; course: LearningCourse; chapter: LearningChapter; provider: ProviderDescriptor } | null {
  for (const adapter of providers) {
    const cat = learning.catalogs[adapter.descriptor.id]
    if (!cat) continue
    for (const chs of Object.values(cat.chapters)) {
      for (const ch of chs) {
        const lecture = (cat.lectures[ch.id] ?? []).find((l) => l.id === lectureId)
        if (!lecture) continue
        const course = cat.courses.find((c) => c.id === lecture.courseId)
        if (!course) continue
        return { lecture, course, chapter: ch, provider: adapter.descriptor }
      }
    }
  }
  return null
}

/** Most recent resumable lecture across providers — re-run after every save + catalog load. */
function computeContinue(): void {
  // Callers write positions/catalogs immediately before this — flush so the
  // reads below see them (Svelte $state writes were synchronous).
  flush()
  const candidates = Object.entries(learning.recency)
    .map(([id, at]) => ({ id, at: at ?? 0 }))
    .sort((a, b) => b.at - a.at)
  for (const cand of candidates) {
    const pos = learning.positions[cand.id] ?? 0
    if (pos < MIN_POSITION_SEC) continue
    const resolved = resolveAcrossCatalogs(cand.id)
    if (!resolved) continue
    if (resolved.lecture.completed) continue
    if (resolved.lecture.durationSec > 0 && pos / resolved.lecture.durationSec >= 0.95) continue
    setLearning((d) => {
      d.continuePoint = {
        providerId: resolved.provider.id,
        providerName: resolved.provider.name,
        courseId: resolved.course.id,
        courseTitle: resolved.course.title,
        chapterTitle: resolved.chapter.title,
        lectureId: resolved.lecture.id,
        lectureTitle: resolved.lecture.title,
        positionSec: pos,
      }
    })
    return
  }
  setLearning((d) => {
    d.continuePoint = null
  })
}

/** Jump the whole workspace to the continue point (provider → course → lecture). */
export async function openContinuePoint(): Promise<void> {
  const cp = learning.continuePoint
  if (!cp) return
  if (learning.activeProviderId !== cp.providerId) {
    setLearning((d) => {
      d.activeProviderId = cp.providerId
      d.activeCourseId = null
      d.activeChapterId = null
      d.activeLectureId = null
    })
    await ensureCatalog(cp.providerId)
  }
  selectLecture(cp.providerId, cp.lectureId)
}
