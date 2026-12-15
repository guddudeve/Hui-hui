// Deterministic content generators — the app's ONLY content source.
// The runtime consumes these arrays via src/lib/local-content.ts and caches
// them in the zustand persist between boots.
// Types + product-config constants live in ./content-types.

import type {
  SubjectId,
  Subject,
  Chapter,
  Video,
  TestItem,
  Question,
  NoteItem,
  DoubtItem,
  DoubtReplyItem,
  Achievement,
  LiveSession,
  HeatCell,
} from './content-types'

export type {
  SubjectId,
  Subject,
  Chapter,
  Video,
  TestItem,
  Question,
  NoteItem,
  DoubtItem,
  Achievement,
  LiveSession,
  HeatCell,
}
export { PERSONAL_MILESTONES, fmtDuration } from './content-types'

function mulberry32(seed: number) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20260616)
const pick = <T>(arr: T[]) => arr[Math.floor(rand() * arr.length)]!
const between = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min
const round2 = (n: number) => Math.round(n * 100) / 100

export const SUBJECTS: Subject[] = [
  { id: 'physics', name: 'Physics', icon: 'Atom', color: 'oklch(0.72 0 0)' },
  { id: 'chemistry', name: 'Chemistry', icon: 'FlaskConical', color: 'oklch(0.7 0 0)' },
  { id: 'maths', name: 'Maths', icon: 'Sigma', color: 'oklch(0.76 0 0)' },
  { id: 'biology', name: 'Biology', icon: 'Dna', color: 'oklch(0.68 0 0)' },
  { id: 'cs', name: 'Computer Science', icon: 'Cpu', color: 'oklch(0.74 0 0)' },
  { id: 'english', name: 'English', icon: 'BookOpen', color: 'oklch(0.78 0 0)' },
]

const INSTRUCTORS = ['NV Sir', 'AS Mam', 'GB Sir', 'MC Sir', 'RK Mam', 'JP Sir']

const CHAPTER_TITLES: Record<SubjectId, string[]> = {
  physics: [
    'Units & Measurements', 'Kinematics', 'Laws of Motion', 'Work, Energy & Power',
    'Rotational Dynamics', 'Gravitation', 'Thermodynamics', 'Oscillations & Waves',
    'Electrostatics', 'Current Electricity', 'Magnetism', 'Modern Physics',
  ],
  chemistry: [
    'Mole Concept', 'Atomic Structure', 'Chemical Bonding', 'Thermochemistry',
    'Equilibrium', 'Redox Reactions', 'Periodic Table', 'Coordination Compounds',
    'Hydrocarbons', 'Haloalkanes', 'Aldehydes & Ketones', 'Biomolecules',
  ],
  maths: [
    'Sets & Relations', 'Complex Numbers', 'Quadratic Equations', 'Sequences & Series',
    'Permutations', 'Binomial Theorem', 'Matrices & Determinants', 'Limits & Continuity',
    'Differentiation', 'Integration', 'Differential Equations', 'Vectors & 3D Geometry',
  ],
  biology: [
    'Cell Biology', 'Biomolecules', 'Plant Physiology', 'Human Physiology',
    'Reproduction', 'Genetics', 'Evolution', 'Biotechnology',
    'Ecology', 'Microbiology', 'Anatomy', 'Molecular Biology',
  ],
  cs: [
    'Programming Basics', 'Data Types', 'Control Flow', 'Functions',
    'Arrays & Strings', 'OOP Concepts', 'Recursion', 'Data Structures',
    'Algorithms', 'Databases', 'Networking', 'Operating Systems',
  ],
  english: [
    'Reading Comprehension', 'Grammar Essentials', 'Vocabulary', 'Sentence Correction',
    'Para Jumbles', 'Critical Reasoning', 'Verbal Analogies', 'Idioms & Phrases',
    'Precis Writing', 'Essay Structure', 'Error Spotting', 'Cloze Test',
  ],
}

const TOPIC_FRAGMENTS = [
  'Introduction & Fundamentals', 'Core Concepts', 'Solved Examples', 'JEE Level Problems',
  'Advanced Applications', 'Previous Year Questions', 'Quick Revision', 'Tricks & Shortcuts',
]

export const chapters: Chapter[] = []
export const videos: Video[] = []

SUBJECTS.forEach((subject) => {
  CHAPTER_TITLES[subject.id].forEach((title, ci) => {
    const chapterId = `${subject.id}-c${ci + 1}`
    chapters.push({
      id: chapterId,
      subjectId: subject.id,
      number: ci + 1,
      title,
      topicCount: 5,
      durationMin: between(95, 220),
    })
    for (let vi = 0; vi < 5; vi++) {
      videos.push({
        id: `${chapterId}-v${vi + 1}`,
        chapterId,
        subjectId: subject.id,
        number: vi + 1,
        title: `${title}: ${TOPIC_FRAGMENTS[vi % TOPIC_FRAGMENTS.length]}`,
        instructor: pick(INSTRUCTORS),
        durationSec: between(18, 62) * 60,
      })
    }
  })
})

// Tests
const TEST_TYPES: TestItem['type'][] = [
  'JEE Main', 'JEE Advanced', 'Chapter Test', 'Full Syllabus', 'Previous Year',
]
const SUBJECT_NAMES = ['Physics', 'Chemistry', 'Maths', 'Full Syllabus']
export const tests: TestItem[] = Array.from({ length: 54 }, (_, i) => {
  const type = TEST_TYPES[i % TEST_TYPES.length]!
  const subject = type === 'Full Syllabus' ? 'Full Syllabus' : pick(SUBJECT_NAMES)
  const deadlineRoll = rand()
  const deadlineHours =
    deadlineRoll < 0.18 ? between(2, 23) : deadlineRoll < 0.4 ? between(24, 70) : null
  return {
    id: `test-${i + 1}`,
    name:
      type === 'Previous Year'
        ? `JEE ${between(2014, 2025)} ${subject} Paper`
        : `${type} Mock ${String(i + 1).padStart(2, '0')} — ${subject}`,
    type,
    subject,
    questionCount: type === 'JEE Advanced' ? 54 : 90,
    durationMin: type === 'JEE Advanced' ? 180 : 120,
    deadlineHours,
    difficulty: pick<TestItem['difficulty']>(['Easy', 'Moderate', 'Hard']),
  }
})

// A reusable question bank for the attempt flow.
// NOTE: the tests route assembles papers client-side with buildQuestions() —
// the same Physics → Chemistry → Maths rotation the former /api/questions
// endpoint served from this very data.
export const QUESTION_BANK: Record<string, { text: string; options: string[]; correct: number; exp: string }[]> = {
  Physics: [
    {
      text: 'A particle moves in a circle of radius R with constant speed v. The magnitude of its acceleration is:',
      options: ['v/R', 'v²/R', 'vR', 'v²R'],
      correct: 1,
      exp: 'Centripetal acceleration a = v²/R, always directed toward the center.',
    },
    {
      text: 'The dimensional formula of Planck constant is the same as that of:',
      options: ['Energy', 'Power', 'Angular momentum', 'Force'],
      correct: 2,
      exp: 'Planck constant h has dimensions [M L² T⁻¹], identical to angular momentum.',
    },
  ],
  Chemistry: [
    {
      text: 'Which of the following has the maximum number of unpaired electrons?',
      options: ['Mn²⁺', 'Fe²⁺', 'Cr²⁺', 'Ni²⁺'],
      correct: 0,
      exp: 'Mn²⁺ (3d⁵) has 5 unpaired electrons, the maximum among the options.',
    },
    {
      text: 'The hybridization of carbon in diamond is:',
      options: ['sp', 'sp²', 'sp³', 'sp³d'],
      correct: 2,
      exp: 'Each carbon in diamond is tetrahedrally bonded → sp³ hybridization.',
    },
  ],
  Maths: [
    {
      text: 'The value of lim(x→0) sin(x)/x is:',
      options: ['0', '1', '∞', 'undefined'],
      correct: 1,
      exp: 'This is a standard limit equal to 1.',
    },
    {
      text: 'If A is a 3×3 matrix with det(A) = 5, then det(2A) equals:',
      options: ['10', '20', '40', '80'],
      correct: 2,
      exp: 'det(kA) = kⁿ det(A) = 2³ × 5 = 40 for a 3×3 matrix.',
    },
  ],
}
const GENERIC_SUBJECTS = ['Physics', 'Chemistry', 'Maths']
const GENERIC_STEMS = [
  {
    text: 'Which principle best explains the core relationship tested in this topic?',
    options: ['Direct proportionality under steady state', 'Conservation across an isolated boundary', 'Inverse-square scaling with distance', 'Equilibrium at zero net rate'],
    correct: 1,
    exp: 'Applying the fundamental conservation or boundary condition yields the consistent solution.',
  },
  {
    text: 'When evaluating a multi-step problem in this area, which step should come first?',
    options: ['Substitute final units immediately', 'Identify known constraints and governing rules', 'Round intermediate figures early', 'Ignore boundary assumptions'],
    correct: 1,
    exp: 'Listing known constraints and selecting the governing rule prevents setup errors before computation.',
  },
]

export function buildQuestions(count: number, subjectNames?: readonly string[]): Question[] {
  const pool = subjectNames && subjectNames.length > 0 ? [...subjectNames] : GENERIC_SUBJECTS
  return Array.from({ length: count }, (_, i) => {
    const subject = pool[i % pool.length]!
    const bank = QUESTION_BANK[subject] ?? GENERIC_STEMS
    const q = bank[i % bank.length]!
    return {
      id: `q-${i + 1}`,
      text: `Q${i + 1}. ${q.text}`,
      options: q.options,
      correctIndex: q.correct,
      explanation: q.exp,
      subject,
    }
  })
}

// Notes
const NOTE_TITLES = [
  'Rotational Motion key formulas', 'Organic reaction map', 'Integration by parts cheatsheet',
  'Electrostatics doubt notes', 'Periodic trends summary', 'Vectors quick recap',
  'Thermodynamics laws', 'Complex number identities', 'Kinematics graphs',
  'Coordination compounds', 'Limits shortcut tricks', 'Modern physics constants',
]
const NOTE_BODIES = [
  'Remember: torque τ = Iα. Moment of inertia depends on mass distribution. For a solid sphere I = 2/5 MR².',
  'Markovnikov vs anti-Markovnikov addition. Peroxide effect reverses orientation for HBr only.',
  '∫u dv = uv − ∫v du. Choose u by ILATE priority: Inverse, Log, Algebraic, Trig, Exponential.',
  'Field due to point charge E = kq/r². Superposition applies. Equipotential surfaces ⟂ field lines.',
  'Atomic radius decreases across a period, increases down a group. IE shows reverse trend.',
]
export const notes: NoteItem[] = Array.from({ length: 28 }, (_, i) => ({
  id: `note-${i + 1}`,
  title: NOTE_TITLES[i % NOTE_TITLES.length]! + (i >= NOTE_TITLES.length ? ` (${Math.floor(i / NOTE_TITLES.length) + 1})` : ''),
  subject: pick(['Physics', 'Chemistry', 'Maths', 'Biology']),
  content: pick(NOTE_BODIES),
  tags: [pick(['formula', 'revision', 'doubt', 'important', 'exam']), pick(['quick', 'detailed', 'pyq'])],
  updatedAt: Date.now() - between(0, 60) * 86400000,
}))

// --- Personal milestones — moved to content-types.ts (product config) ------

// Activity feed
const ACTIVITY_TEMPLATES = [
  { type: 'video', label: 'Completed “Rotational Dynamics: JEE Level Problems”' },
  { type: 'test', label: 'Scored 168/300 on JEE Main Mock 12' },
  { type: 'note', label: 'Created note “Integration by parts cheatsheet”' },
  { type: 'live', label: 'Attended Live: Electrostatics with NV Sir' },
  { type: 'streak', label: 'Extended study streak to 23 days' },
  { type: 'badge', label: 'Unlocked “Century Club” achievement' },
]
export const activity = Array.from({ length: 18 }, (_, i) => {
  const t = ACTIVITY_TEMPLATES[i % ACTIVITY_TEMPLATES.length]!
  return { id: `act-${i + 1}`, type: t.type, label: t.label, minutesAgo: (i + 1) * between(20, 95) }
})

// Achievements
const ACH: Omit<Achievement, 'id'>[] = [
  { title: 'First Steps', description: 'Complete your first video lecture', category: 'Study Streak', rarity: 'Common', icon: 'Footprints', earned: true, earnedAt: '12 Jan 2026', progress: 1 },
  { title: 'Week Warrior', description: 'Maintain a 7-day study streak', category: 'Study Streak', rarity: 'Common', icon: 'Flame', earned: true, earnedAt: '19 Jan 2026', progress: 1 },
  { title: 'Unstoppable', description: 'Maintain a 30-day study streak', category: 'Study Streak', rarity: 'Rare', icon: 'Zap', earned: true, earnedAt: '14 Feb 2026', progress: 1 },
  { title: 'Iron Will', description: 'Maintain a 100-day study streak', category: 'Study Streak', rarity: 'Epic', icon: 'Shield', earned: false, earnedAt: null, progress: 0.62 },
  { title: 'Century Club', description: 'Score above 100 in 10 tests', category: 'Test Mastery', rarity: 'Rare', icon: 'Target', earned: true, earnedAt: '02 Mar 2026', progress: 1 },
  { title: 'Perfectionist', description: 'Score 100% on any test', category: 'Test Mastery', rarity: 'Epic', icon: 'Crown', earned: false, earnedAt: null, progress: 0.94 },
  { title: 'Test Titan', description: 'Attempt 50 tests', category: 'Test Mastery', rarity: 'Rare', icon: 'Swords', earned: true, earnedAt: '08 Mar 2026', progress: 1 },
  { title: 'Physics Sage', description: 'Complete all Physics chapters', category: 'Subject Expert', rarity: 'Epic', icon: 'Atom', earned: false, earnedAt: null, progress: 0.71 },
  { title: 'Chem Master', description: 'Complete all Chemistry chapters', category: 'Subject Expert', rarity: 'Epic', icon: 'FlaskConical', earned: false, earnedAt: null, progress: 0.55 },
  { title: 'Maths Maestro', description: 'Complete all Maths chapters', category: 'Subject Expert', rarity: 'Epic', icon: 'Sigma', earned: false, earnedAt: null, progress: 0.48 },
  { title: 'Triple Crown', description: 'Reach 80% in all three core subjects', category: 'Subject Expert', rarity: 'Legendary', icon: 'Trophy', earned: false, earnedAt: null, progress: 0.4 },
  { title: 'Night Owl', description: 'Study after midnight 10 times', category: 'Special', rarity: 'Common', icon: 'Moon', earned: true, earnedAt: '21 Jan 2026', progress: 1 },
  { title: 'Early Bird', description: 'Study before 6 AM 10 times', category: 'Special', rarity: 'Rare', icon: 'Sunrise', earned: false, earnedAt: null, progress: 0.3 },
  { title: 'PB Breaker', description: 'Beat your own personal best 3 times', category: 'Special', rarity: 'Epic', icon: 'Medal', earned: true, earnedAt: '11 Mar 2026', progress: 1 },
  { title: 'Sharp Shooter', description: 'Score 90% or more in any test', category: 'Special', rarity: 'Legendary', icon: 'Sparkles', earned: false, earnedAt: null, progress: 0.12 },
  { title: 'Doubt Destroyer', description: 'Ask 100 doubts on the forum', category: 'Special', rarity: 'Rare', icon: 'MessageCircleQuestion', earned: false, earnedAt: null, progress: 0.66 },
  // Live-tracked achievements (progress derived from real store state — see lib/achievements.ts)
  { title: 'Half Century', description: 'Attempt 50 mock tests', category: 'Test Mastery', rarity: 'Rare', icon: 'Flag', earned: false, earnedAt: null, progress: 0.48 },
  { title: 'Deep Focus', description: 'Complete 4 focus sessions', category: 'Study Streak', rarity: 'Rare', icon: 'Timer', earned: false, earnedAt: null, progress: 0 },
  { title: 'Archive Keeper', description: 'Build a library of 35 notes', category: 'Special', rarity: 'Common', icon: 'Archive', earned: false, earnedAt: null, progress: 0.8 },
  { title: 'Video Virtuoso', description: 'Complete 200 video lectures', category: 'Study Streak', rarity: 'Epic', icon: 'MonitorPlay', earned: false, earnedAt: null, progress: 0.82 },
  { title: 'Marathoner', description: 'Log 150 total study hours', category: 'Study Streak', rarity: 'Epic', icon: 'Hourglass', earned: false, earnedAt: null, progress: 0.74 },
]
export const achievements: Achievement[] = ACH.map((a, i) => ({ ...a, id: `ach-${i + 1}` }))

// Live sessions
export const liveSessions: LiveSession[] = [
  { id: 'live-1', subject: 'Physics', topic: 'Rotational Dynamics — Torque & Angular Momentum', instructor: 'NV Sir', startsInHours: 0, viewers: 1240, isLive: true },
  { id: 'live-2', subject: 'Chemistry', topic: 'Chemical Equilibrium — Le Chatelier', instructor: 'AS Mam', startsInHours: 2, viewers: 0, isLive: false },
  { id: 'live-3', subject: 'Maths', topic: 'Definite Integration Marathon', instructor: 'GB Sir', startsInHours: 5, viewers: 0, isLive: false },
  { id: 'live-4', subject: 'Physics', topic: 'Modern Physics — Photoelectric Effect', instructor: 'MC Sir', startsInHours: 26, viewers: 0, isLive: false },
  { id: 'live-5', subject: 'Maths', topic: 'Probability Crash Course', instructor: 'RK Mam', startsInHours: 49, viewers: 0, isLive: false },
]

// Doubts
const DOUBT_QS = [
  'Why is angular momentum conserved when no external torque acts?',
  'How do I decide SN1 vs SN2 mechanism quickly in exams?',
  'What is the trick to solve limits of the form 1^∞?',
  'Can someone explain the physical meaning of the work-energy theorem?',
  'Why does electronegativity increase across a period?',
  'How to integrate sec³(x) dx step by step?',
  'Difference between drift velocity and thermal velocity?',
  'When do we use Beer-Lambert law in numericals?',
]
// Doubt-forum seed askers (peers around you — the forum is the one place other
// names still appear; standings/rankings themselves are gone).
const FIRST = ['Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Krishna', 'Ishaan', 'Ananya', 'Diya', 'Saanvi', 'Aadhya', 'Kiara', 'Myra', 'Ira', 'Tara', 'Kabir', 'Rohan', 'Neha']
const LAST = ['Sharma', 'Verma', 'Gupta', 'Iyer', 'Reddy', 'Nair', 'Patel', 'Singh', 'Das', 'Mehta', 'Rao', 'Joshi', 'Bose', 'Kapoor', 'Menon']

// Task 48 — threaded answers. Each seeded doubt carries `answers` peer
// replies drawn from subject-aware pools (spliced so a thread never repeats
// itself), timestamped staggered AFTER the doubt but never in the future.
// A resolved thread with answers gets one asker-endorsed reply so the UI
// demos the full path: expand thread → accepted answer → resolved chip.
const ANSWER_POOL: Record<string, string[]> = {
  Physics: [
    'Torque about the pivot is zero only when the line of action passes through it — draw the FBD first and it clicks.',
    'Try the rotating-frame view; the pseudo-torque makes the conservation argument obvious.',
    'Classic JEE Advanced trap: check whether the external force acts AT the pivot before applying conservation.',
    'HC Verma ch. 10, example 12 mirrors this exact setup — worked the long way there.',
  ],
  Chemistry: [
    'Polar protic solvent + weak nucleophile ⇒ SN1 almost always. That one-liner is worth memorizing.',
    'Check carbocation stability first — tertiary means SN1/E1 dominate and SN2 is basically out.',
    'Decide in this order: substrate → solvent → nucleophile strength. Fastest reliable elimination.',
    'The leaving-group ability table in NCERT ch. 6 settles this instantly.',
  ],
  Maths: [
    'Rewrite the base as e^(ln …) and use the standard 1^∞ limit — falls out in two lines.',
    'Substitute t = tan(x/2) and the integral collapses into partial fractions.',
    'A series expansion around the limit point beats L’Hôpital here — fewer terms to track.',
    'Practice the 2023 JEE Main shift-2 variant of this one; same trick, nastier numbers.',
  ],
}

export const doubts: DoubtItem[] = DOUBT_QS.map((q, i) => {
  const subject = pick(['Physics', 'Chemistry', 'Maths'])
  const hoursAgo = between(1, 72)
  const doubtAt = Date.now() - hoursAgo * 3_600_000
  const answers = between(0, 5)
  const pool = [...ANSWER_POOL[subject]!]
  const replies: DoubtReplyItem[] = Array.from({ length: answers }, (_, k) => ({
    id: `reply-${i + 1}-${k + 1}`,
    text: pool.length > 1 ? pool.splice(Math.floor(rand() * pool.length), 1)[0]! : pick(ANSWER_POOL[subject]!),
    author: `${pick(FIRST)} ${pick(LAST)}`,
    mine: false,
    at: Math.min(doubtAt + (k + 1) * between(25, 200) * 60_000, Date.now() - 60_000),
  }))
  const resolved = replies.length > 0 && rand() > 0.35
  const acceptedReplyId = resolved && rand() > 0.3 ? replies[0]!.id : undefined
  return {
    id: `doubt-${i + 1}`,
    text: q,
    subject,
    asker: `${pick(FIRST)} ${pick(LAST)}`,
    answers: replies.length,
    upvotes: between(2, 48),
    hoursAgo,
    resolved,
    mine: i % 4 === 0,
    replies,
    acceptedReplyId,
  }
})

// Test history (last attempts)
export const testHistory = Array.from({ length: 24 }, (_, i) => {
  const score = Math.round(Math.max(60, Math.min(290, 140 + (rand() - 0.4) * 120)))
  return {
    id: `hist-${i + 1}`,
    name: pick(tests).name,
    type: pick(TEST_TYPES),
    subject: pick(SUBJECT_NAMES),
    daysAgo: i * between(2, 6),
    score,
    total: 300,
    timeTaken: between(72, 178),
    trend: i === 0 ? 0 : score - between(120, 170),
  }
})

// Study-hours series (6 months) — skewed toward evening, declining a bit
export const studyHours = Array.from({ length: 30 }, (_, i) => ({
  day: `${i + 1}`,
  hours: round2(2.5 + Math.sin(i / 3) * 1.2 + rand() * 1.6),
}))

export const scoreTrend = Array.from({ length: 12 }, (_, i) => ({
  test: `T${i + 1}`,
  score: Math.round(120 + i * 4 + (rand() - 0.5) * 40),
}))

export const subjectCompletion = SUBJECTS.slice(0, 5).map((s, i) => ({
  subject: s.name,
  value: [71, 55, 48, 40, 33][i]!,
}))

// 15-week study heatmap (105 days ending today). Deterministic pseudo-random
// with weekend dips, a few rest days and some deep-work streaks.
export const studyHeatmap: HeatCell[] = (() => {
  const cells: HeatCell[] = []
  const today = new Date()
  for (let i = 104; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    const dow = d.getDay()
    const weekend = dow === 0 || dow === 6
    const r = rand()
    // ~12% rest days, weekends lighter on average
    let minutes = 0
    if (r > (weekend ? 0.3 : 0.12)) {
      const base = weekend ? 45 : 110
      minutes = Math.round(base + rand() * (weekend ? 90 : 200))
      // occasional deep-work day
      if (rand() > 0.92) minutes = Math.round(minutes * 1.7)
    }
    // Task 29: the streak is now DERIVED from this heatmap, so keep the
    // recent stretch coherent with the demo story — the last 23 days
    // (ending yesterday) are always active, and TODAY stays at 0 ("not
    // studied yet") so real study time visibly extends the streak 23 → 24.
    if (i === 0) minutes = 0
    else if (i <= 23 && minutes === 0) minutes = Math.round(45 + rand() * 75)
    else if (i === 24) minutes = 0 // the rest day that bounds the 23-day streak
    cells.push({
      date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      minutes,
    })
  }
  return cells
})()
