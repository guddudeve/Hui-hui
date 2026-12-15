import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildChapterSkillGraph,
  buildDailyQuests,
  buildSkillTree,
  computePlayerLevel,
  masteryTierFor,
  pickRecommendedAction,
  xpForLevelStep,
} from './game-progression'

test('computePlayerLevel advances levels and ranks cleanly across XP thresholds', () => {
  const lvl1 = computePlayerLevel(0, 0)
  assert.equal(lvl1.level, 1)
  assert.equal(lvl1.rankTitle, 'Initiate')
  assert.equal(lvl1.xpForNextLevel, xpForLevelStep(1))
  assert.equal(lvl1.streakMultiplier, 1.0)

  // Level 1 needs 200 XP, Level 2 needs 250 XP, Level 3 needs 300 XP -> 750 reaches Level 4
  const lvl4 = computePlayerLevel(800, 7)
  assert.equal(lvl4.level, 4)
  assert.equal(lvl4.xpIntoLevel, 50)
  assert.equal(lvl4.rankTitle, 'Apprentice')
  assert.equal(lvl4.streakMultiplier, 1.25)

  const high = computePlayerLevel(2855, 14)
  assert.ok(high.level >= 8)
  assert.equal(high.streakMultiplier, 1.5)
})

test('buildDailyQuests tracks completion and claimed status accurately', () => {
  const quests = buildDailyQuests({
    hoursToday: 3,
    dailyGoalHours: 6,
    focusSessionsToday: 1,
    history: [
      {
        id: 'h-1',
        name: 'Mock 01',
        type: 'Chapter Test',
        subject: 'Physics',
        daysAgo: 0,
        score: 80,
        total: 100,
        timeTaken: 35,
        trend: 4,
      },
    ],
    notes: [
      { id: 'n1', title: 'N1', subject: 'Physics', content: '', tags: [], updatedAt: 1 },
      { id: 'n2', title: 'N2', subject: 'Maths', content: '', tags: [], updatedAt: 2 },
    ],
    claimedTodayIds: ['quest-focus'],
  })

  const focusQ = quests.find((q) => q.id === 'quest-focus')!
  const goalQ = quests.find((q) => q.id === 'quest-goal')!
  const arenaQ = quests.find((q) => q.id === 'quest-arena')!
  const notesQ = quests.find((q) => q.id === 'quest-notes')!

  assert.equal(focusQ.completed, true)
  assert.equal(focusQ.claimed, true)
  assert.equal(goalQ.completed, false)
  assert.equal(goalQ.progressPct, 50)
  assert.equal(arenaQ.completed, true)
  assert.equal(arenaQ.claimed, false)
  assert.equal(notesQ.completed, false)
  assert.equal(notesQ.current, 2)
})

test('buildSkillTree picks next uncompleted video and mastery tier', () => {
  assert.equal(masteryTierFor(92), 'Master')
  assert.equal(masteryTierFor(50), 'Adept')
  assert.equal(masteryTierFor(10), 'Initiate')

  const tree = buildSkillTree(
    [{ id: 'physics', name: 'Physics', icon: 'Atom', color: '#fff' }],
    [
      { id: 'ch-1', subjectId: 'physics', number: 1, title: 'Kinematics', topicCount: 2, durationMin: 40 },
      { id: 'ch-2', subjectId: 'physics', number: 2, title: 'Dynamics', topicCount: 2, durationMin: 50 },
    ],
    [
      { id: 'v-1', chapterId: 'ch-1', subjectId: 'physics', number: 1, title: 'Vectors', instructor: 'Prof', durationSec: 600 },
      { id: 'v-2', chapterId: 'ch-2', subjectId: 'physics', number: 1, title: 'Newton Laws', instructor: 'Prof', durationSec: 800 },
    ],
    { 'v-1': { fraction: 1, completed: true }, 'v-2': { fraction: 0.4, completed: false } },
    { physics: 0.5, chemistry: 0, maths: 0, biology: 0, cs: 0, english: 0 },
  )

  assert.equal(tree.length, 1)
  assert.equal(tree[0]!.tier, 'Adept')
  assert.equal(tree[0]!.completedChapters, 1)
  assert.equal(tree[0]!.nextChapterTitle, 'Dynamics')
  assert.equal(tree[0]!.nextVideoId, 'v-2')

  const rec = pickRecommendedAction([], tree)
  assert.equal(rec.route, 'learning')
  assert.equal(rec.videoId, 'v-2')

  const claimableRec = pickRecommendedAction(
    [
      {
        id: 'quest-arena',
        title: 'Arena Trial',
        subtitle: 'Complete a timed practice test',
        current: 1,
        target: 1,
        unit: 'test',
        progressPct: 100,
        rewardXp: 120,
        completed: true,
        claimed: false,
        route: 'tests',
        actionLabel: 'Enter Tests',
      },
    ],
    tree,
  )
  assert.equal(claimableRec.ctaLabel, 'Claim +120 XP')
  assert.equal(claimableRec.claimQuestId, 'quest-arena')
})

test('buildChapterSkillGraph computes mastered, active, unlocked, and locked chapter states', () => {
  const chapters = Array.from({ length: 6 }, (_, i) => ({
    id: `phy-c${i + 1}`,
    subjectId: 'physics' as const,
    number: i + 1,
    title: `Chapter ${i + 1}`,
    topicCount: 1,
    durationMin: 60,
  }))
  const videos = chapters.map((c) => ({
    id: `${c.id}-v1`,
    chapterId: c.id,
    subjectId: 'physics' as const,
    number: 1,
    title: `${c.title} Intro`,
    instructor: 'NV Sir',
    durationSec: 600,
  }))

  const graph = buildChapterSkillGraph('physics', chapters, videos, {
    'phy-c1-v1': { fraction: 1, completed: true },
    'phy-c4-v1': { fraction: 0.5, completed: false },
  })

  assert.equal(graph.nodes.length, 6)
  assert.equal(graph.nodes[0]!.status, 'mastered')
  assert.equal(graph.nodes[1]!.status, 'unlocked')
  assert.equal(graph.nodes[3]!.status, 'active')
  assert.equal(graph.nodes[4]!.status, 'unlocked')
  assert.equal(graph.nodes[5]!.status, 'locked')
  assert.ok(graph.edges.some((e) => e.fromId === 'phy-c1' && e.toId === 'phy-c4' && e.unlocked))
  assert.ok(graph.edges.some((e) => e.fromId === 'phy-c3' && e.toId === 'phy-c6' && !e.unlocked))
})

test('buildChapterSkillGraph keeps alternative-prerequisite chapters locked until one prerequisite is mastered', () => {
  const chapters = Array.from({ length: 5 }, (_, i) => ({
    id: `phy-c${i + 1}`,
    subjectId: 'physics' as const,
    number: i + 1,
    title: `Chapter ${i + 1}`,
    topicCount: 1,
    durationMin: 60,
  }))
  const videos = chapters.map((chapter) => ({
    id: `${chapter.id}-v1`,
    chapterId: chapter.id,
    subjectId: 'physics' as const,
    number: 1,
    title: `${chapter.title} Intro`,
    instructor: 'NV Sir',
    durationSec: 600,
  }))

  const withNoPrerequisitesMastered = buildChapterSkillGraph('physics', chapters, videos, {})
  const branch = withNoPrerequisitesMastered.nodes[4]!
  assert.deepEqual(branch.prerequisiteIds, ['phy-c1', 'phy-c2'])
  assert.equal(branch.status, 'locked')

  const withOnePrerequisiteMastered = buildChapterSkillGraph('physics', chapters, videos, {
    'phy-c2-v1': { fraction: 1, completed: true },
  })
  assert.equal(withOnePrerequisiteMastered.nodes[4]!.status, 'unlocked')
})

