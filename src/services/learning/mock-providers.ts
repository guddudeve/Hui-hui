// ============================================================================
// LEARNING — local catalog adapter.
// ----------------------------------------------------------------------------
// Delta Local Library maps the live store catalog (subjects → courses,
// chapters → chapters, videos → lectures) with completion mirrored from
// store.videoProgress and resume positions supplied by the learning service.
// ============================================================================
import type {
  LearningChapter,
  LearningCourse,
  LearningLecture,
  ProviderDescriptor,
} from '@/api/contracts/entities'
import { requireCapability } from '@/api/contracts/providers'
import type { LearningProviderAdapter } from '@/api/contracts/providers'
import type { Chapter, Subject, Video } from '@/data/content/content-types'
import { appStore } from '@/state/store'
import { MockPlayerController } from './player.service'

// ----------------------------------------------------------------------------
// Delta Local Library (id `delta-local`, kind `local`, connected)
// ----------------------------------------------------------------------------

const DELTA_LOCAL_DESCRIPTOR: ProviderDescriptor = {
  id: 'delta-local',
  name: 'Delta Local Library',
  kind: 'local',
  description: 'Subjects, chapters and lectures from the live Delta catalog.',
  connection: 'connected',
  capabilities: {
    metadata: true,
    courseListing: true,
    lectureListing: true,
    playback: true,
    playbackControl: true,
    seek: true,
    playbackPosition: true,
    bookmarks: true,
    authentication: false,
  },
}

/** Most frequent instructor of a subject's videos (deterministic — first max wins). */
function primaryInstructor(vids: Video[]): string {
  const counts = new Map<string, number>()
  let best = ''
  let bestCount = 0
  for (const v of vids) {
    const n = (counts.get(v.instructor) ?? 0) + 1
    counts.set(v.instructor, n)
    if (n > bestCount) {
      bestCount = n
      best = v.instructor
    }
  }
  return best || 'Delta Faculty'
}

function localSubjects(all: Subject[]): Subject[] {
  return all
}

function localChaptersOf(subjectId: string): Chapter[] {
  const s = appStore.getState()
  return s.chapters
    .filter((c) => c.subjectId === subjectId)
    .sort((a, b) => a.number - b.number)
}

function toLecture(video: Video, completed: boolean, positionSec: number | undefined): LearningLecture {
  return {
    id: video.id,
    providerId: 'delta-local',
    courseId: video.subjectId,
    chapterId: video.chapterId,
    index: video.number,
    title: video.title,
    instructor: video.instructor,
    durationSec: video.durationSec,
    completed,
    positionSec,
  }
}

/**
 * Factory — the learning service injects the persisted positions record so the
 * local adapter can report honest resume points without importing the service.
 */
export function createLocalProvider(getPositions: () => Record<string, number>): LearningProviderAdapter {
  const caps = DELTA_LOCAL_DESCRIPTOR.capabilities

  function positionOf(video: Video): number | undefined {
    const pos = getPositions()[video.id]
    if (pos === undefined) return undefined
    if (pos <= 0 || pos >= video.durationSec) return undefined
    return Math.floor(pos)
  }

  return {
    descriptor: DELTA_LOCAL_DESCRIPTOR,

    async listCourses(): Promise<LearningCourse[]> {
      requireCapability(caps, 'courseListing', DELTA_LOCAL_DESCRIPTOR.name)
      const s = appStore.getState()
      return localSubjects(s.subjects).map((sub) => {
        const vids = s.videos.filter((v) => v.subjectId === sub.id)
        const chapters = localChaptersOf(sub.id)
        const done = vids.filter((v) => s.videoProgress[v.id]?.completed).length
        return {
          id: sub.id,
          providerId: 'delta-local',
          title: `${sub.name} — ${s.profile.examName || 'Study'} Track`,
          subject: sub.name,
          description: `${chapters.length} chapters and ${vids.length} lectures mapped live from the Delta catalog.`,
          instructor: primaryInstructor(vids),
          lectureCount: vids.length,
          totalMinutes: Math.round(vids.reduce((acc, v) => acc + v.durationSec, 0) / 60),
          progressFraction: vids.length > 0 ? done / vids.length : 0,
        }
      })
    },

    async listChapters(courseId: string): Promise<LearningChapter[]> {
      requireCapability(caps, 'courseListing', DELTA_LOCAL_DESCRIPTOR.name)
      requireCapability(caps, 'lectureListing', DELTA_LOCAL_DESCRIPTOR.name)
      const s = appStore.getState()
      return localChaptersOf(courseId).map((ch) => {
        const vids = s.videos.filter((v) => v.chapterId === ch.id)
        return {
          id: ch.id,
          courseId: ch.subjectId,
          index: ch.number,
          title: ch.title,
          lectureCount: vids.length,
          totalMinutes: Math.round(vids.reduce((acc, v) => acc + v.durationSec, 0) / 60),
        }
      })
    },

    async listLectures(chapterId: string): Promise<LearningLecture[]> {
      requireCapability(caps, 'lectureListing', DELTA_LOCAL_DESCRIPTOR.name)
      const s = appStore.getState()
      return s.videos
        .filter((v) => v.chapterId === chapterId)
        .sort((a, b) => a.number - b.number)
        .map((v) => toLecture(v, s.videoProgress[v.id]?.completed ?? false, positionOf(v)))
    },

    async getLecture(lectureId: string): Promise<LearningLecture | null> {
      requireCapability(caps, 'lectureListing', DELTA_LOCAL_DESCRIPTOR.name)
      const s = appStore.getState()
      const video = s.videos.find((v) => v.id === lectureId)
      if (!video) return null
      return toLecture(video, s.videoProgress[video.id]?.completed ?? false, positionOf(video))
    },

    async createPlayer(lecture: LearningLecture) {
      requireCapability(caps, 'playback', DELTA_LOCAL_DESCRIPTOR.name)
      const completed = appStore.getState().videoProgress[lecture.id]?.completed ?? false
      const stored = getPositions()[lecture.id] ?? lecture.positionSec ?? 0
      // completed lectures replay from the top; otherwise resume below the end
      const startAt = completed ? 0 : Math.min(Math.floor(stored), Math.max(0, lecture.durationSec - 1))
      return new MockPlayerController(lecture, caps, {
        startAtSec: startAt,
        providerName: DELTA_LOCAL_DESCRIPTOR.name,
      })
    },
  }
}
