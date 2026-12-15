// Universal Exam & Subject Catalog Builder.
// Gives Project Delta an open-ended library of global exam tracks, broad
// academic/professional subjects, custom subject creation, and deterministic
// syllabus/lecture/test generation for ANY subject the user chooses.

import type {
  Chapter,
  LiveSession,
  Subject,
  SubjectId,
  TestItem,
  Video,
} from './content-types'
import { SUBJECTS as BASE_SUBJECTS, chapters as baseChapters, videos as baseVideos } from './mock-data'

export type SubjectCategory =
  | 'STEM'
  | 'Medicine & Health'
  | 'Business & Law'
  | 'Humanities'
  | 'Tech & Data'
  | 'Languages & Skills'

export interface LibrarySubject extends Subject {
  category: SubjectCategory
}

export interface ExamPreset {
  id: string
  name: string
  category: string
  blurb: string
  subjectIds: SubjectId[]
}

const SHADES = [
  'oklch(0.76 0 0)',
  'oklch(0.72 0 0)',
  'oklch(0.70 0 0)',
  'oklch(0.74 0 0)',
  'oklch(0.68 0 0)',
  'oklch(0.78 0 0)',
]

export const SUBJECT_LIBRARY: LibrarySubject[] = [
  // STEM
  { id: 'physics', name: 'Physics', icon: 'Atom', color: SHADES[0]!, category: 'STEM' },
  { id: 'chemistry', name: 'Chemistry', icon: 'FlaskConical', color: SHADES[1]!, category: 'STEM' },
  { id: 'maths', name: 'Mathematics', icon: 'Sigma', color: SHADES[2]!, category: 'STEM' },
  { id: 'biology', name: 'Biology', icon: 'Dna', color: SHADES[3]!, category: 'STEM' },
  { id: 'statistics', name: 'Statistics & Probability', icon: 'BarChart3', color: SHADES[4]!, category: 'STEM' },
  { id: 'engineering', name: 'Engineering Mechanics', icon: 'Cpu', color: SHADES[5]!, category: 'STEM' },

  // Medicine & Health
  { id: 'anatomy', name: 'Anatomy & Physiology', icon: 'Heart', color: SHADES[0]!, category: 'Medicine & Health' },
  { id: 'biochemistry', name: 'Biochemistry', icon: 'FlaskConical', color: SHADES[1]!, category: 'Medicine & Health' },
  { id: 'pharmacology', name: 'Pharmacology', icon: 'Activity', color: SHADES[2]!, category: 'Medicine & Health' },
  { id: 'psychology', name: 'Psychology', icon: 'Sparkles', color: SHADES[3]!, category: 'Medicine & Health' },

  // Business & Law
  { id: 'economics', name: 'Economics', icon: 'TrendingUp', color: SHADES[0]!, category: 'Business & Law' },
  { id: 'accounting', name: 'Financial Accounting', icon: 'ClipboardList', color: SHADES[1]!, category: 'Business & Law' },
  { id: 'finance', name: 'Corporate Finance', icon: 'Gauge', color: SHADES[2]!, category: 'Business & Law' },
  { id: 'law', name: 'Constitutional & Case Law', icon: 'Shield', color: SHADES[3]!, category: 'Business & Law' },
  { id: 'management', name: 'Business Strategy', icon: 'Target', color: SHADES[4]!, category: 'Business & Law' },

  // Humanities
  { id: 'history', name: 'World History', icon: 'BookOpen', color: SHADES[0]!, category: 'Humanities' },
  { id: 'polsci', name: 'Political Science', icon: 'Flag', color: SHADES[1]!, category: 'Humanities' },
  { id: 'geography', name: 'Geography', icon: 'Compass', color: SHADES[2]!, category: 'Humanities' },
  { id: 'philosophy', name: 'Ethics & Philosophy', icon: 'Award', color: SHADES[3]!, category: 'Humanities' },
  { id: 'sociology', name: 'Sociology', icon: 'Users', color: SHADES[4]!, category: 'Humanities' },

  // Tech & Data
  { id: 'cs', name: 'Computer Science', icon: 'Cpu', color: SHADES[0]!, category: 'Tech & Data' },
  { id: 'data-science', name: 'Data Science & ML', icon: 'Database', color: SHADES[1]!, category: 'Tech & Data' },
  { id: 'cloud', name: 'Cloud & Architecture', icon: 'Cloud', color: SHADES[2]!, category: 'Tech & Data' },
  { id: 'security', name: 'Cybersecurity', icon: 'Lock', color: SHADES[3]!, category: 'Tech & Data' },

  // Languages & Skills
  { id: 'english', name: 'English & Literature', icon: 'BookOpen', color: SHADES[0]!, category: 'Languages & Skills' },
  { id: 'reasoning', name: 'Logical & Critical Reasoning', icon: 'Puzzle', color: SHADES[1]!, category: 'Languages & Skills' },
  { id: 'quant', name: 'Quantitative Aptitude', icon: 'Sigma', color: SHADES[2]!, category: 'Languages & Skills' },
  { id: 'spanish', name: 'Spanish', icon: 'NotebookPen', color: SHADES[3]!, category: 'Languages & Skills' },
  { id: 'french', name: 'French', icon: 'NotebookPen', color: SHADES[4]!, category: 'Languages & Skills' },
]

export const EXAM_PRESETS: ExamPreset[] = [
  {
    id: 'university',
    name: 'University / College',
    category: 'Academic',
    blurb: 'Mathematics · Economics · Writing · CS',
    subjectIds: ['maths', 'economics', 'english', 'cs'],
  },
  {
    id: 'sat-act',
    name: 'SAT / ACT / AP',
    category: 'High School',
    blurb: 'Maths · English · Physics · History',
    subjectIds: ['maths', 'english', 'physics', 'history'],
  },
  {
    id: 'medical',
    name: 'MCAT / USMLE / NEET',
    category: 'Medicine',
    blurb: 'Biology · Biochemistry · Anatomy · Chemistry',
    subjectIds: ['biology', 'biochemistry', 'anatomy', 'chemistry'],
  },
  {
    id: 'engineering',
    name: 'JEE / GATE / FE',
    category: 'Engineering',
    blurb: 'Physics · Chemistry · Mathematics · CS',
    subjectIds: ['physics', 'chemistry', 'maths', 'cs'],
  },
  {
    id: 'civil-services',
    name: 'UPSC / Civil Services',
    category: 'Public Policy',
    blurb: 'History · Political Science · Economics · Geography',
    subjectIds: ['history', 'polsci', 'economics', 'geography'],
  },
  {
    id: 'finance-biz',
    name: 'CFA / CPA / GMAT',
    category: 'Business',
    blurb: 'Accounting · Finance · Economics · Quant',
    subjectIds: ['accounting', 'finance', 'economics', 'quant'],
  },
  {
    id: 'law-lsat',
    name: 'LSAT / Bar Exam',
    category: 'Law',
    blurb: 'Law · Reasoning · Ethics · Reading',
    subjectIds: ['law', 'reasoning', 'philosophy', 'english'],
  },
  {
    id: 'tech-certs',
    name: 'AWS / Cloud / Tech Certs',
    category: 'Technology',
    blurb: 'Cloud · CS · Security · Data Science',
    subjectIds: ['cloud', 'cs', 'security', 'data-science'],
  },
  {
    id: 'language-aptitude',
    name: 'IELTS / TOEFL / Languages',
    category: 'Languages',
    blurb: 'English · Reasoning · Spanish',
    subjectIds: ['english', 'reasoning', 'spanish'],
  },
  {
    id: 'custom',
    name: 'Custom Exam / Self-Study',
    category: 'Any Goal',
    blurb: 'Name your own exam & build any subject list',
    subjectIds: [],
  },
]

const EXTRA_CHAPTER_TITLES: Record<string, string[]> = {
  statistics: [
    'Descriptive Statistics', 'Probability Foundations', 'Random Variables', 'Probability Distributions',
    'Sampling & Estimation', 'Hypothesis Testing', 'Regression Analysis', 'Bayesian Inference',
  ],
  engineering: [
    'Statics & Equilibrium', 'Trusses & Frames', 'Kinematics of Rigid Bodies', 'Strength of Materials',
    'Fluid Mechanics', 'Heat Transfer', 'Control Systems', 'Machine Design',
  ],
  anatomy: [
    'Cellular Organization', 'Musculoskeletal System', 'Nervous System', 'Cardiovascular System',
    'Respiratory Physiology', 'Renal Physiology', 'Endocrine System', 'Digestive & Immune Systems',
  ],
  biochemistry: [
    'Amino Acids & Proteins', 'Enzyme Kinetics', 'Carbohydrate Metabolism', 'Citric Acid Cycle',
    'Oxidative Phosphorylation', 'Lipid Metabolism', 'Nucleic Acids', 'Gene Expression',
  ],
  pharmacology: [
    'Pharmacokinetics', 'Pharmacodynamics', 'Autonomic Drugs', 'Cardiovascular Agents',
    'CNS Pharmacology', 'Antimicrobials', 'Chemotherapy Principles', 'Toxicology',
  ],
  psychology: [
    'Research Methods', 'Biological Bases of Behavior', 'Sensation & Perception', 'Learning & Memory',
    'Cognition & Language', 'Developmental Psychology', 'Social Psychology', 'Clinical Disorders',
  ],
  economics: [
    'Supply & Demand', 'Consumer Theory', 'Market Structures', 'Macroeconomic Indicators',
    'Monetary Policy', 'Fiscal Policy', 'International Trade', 'Economic Growth',
  ],
  accounting: [
    'Accounting Equation & Ledger', 'Revenue Recognition', 'Income Statement Analysis', 'Balance Sheet & Cash Flows',
    'Inventory & Costing', 'Long-Term Assets', 'Liabilities & Leases', 'Financial Ratios',
  ],
  finance: [
    'Time Value of Money', 'Bond Valuation', 'Equity Valuation', 'Risk & Return (CAPM)',
    'Capital Budgeting', 'Cost of Capital', 'Working Capital', 'Derivatives & Hedging',
  ],
  law: [
    'Constitutional Structure', 'Judicial Review & Rights', 'Contracts & Consideration', 'Breach & Remedies',
    'Torts & Negligence', 'Criminal Law & Procedure', 'Evidence Rules', 'Property & Ethics',
  ],
  management: [
    'Competitive Advantage', 'Industry Structure', 'Organizational Design', 'Operations & Supply Chain',
    'Go-To-Market Strategy', 'Product & Pricing', 'Capital Allocation', 'Case Studies',
  ],
  history: [
    'Ancient Civilizations', 'Classical Empires', 'Medieval Trade & Society', 'Renaissance & Reformation',
    'Industrial Revolution', 'Modern Nation States', '20th Century Conflicts', 'Contemporary Global Order',
  ],
  polsci: [
    'Political Theory & Ideologies', 'Constitutional Frameworks', 'Legislatures & Executives', 'Federalism & Governance',
    'Public Policy Analysis', 'Electoral Systems', 'International Relations', 'Global Institutions',
  ],
  geography: [
    'Geomorphology', 'Climatology & Weather', 'Oceanography', 'Biogeography',
    'Population & Migration', 'Urban & Economic Geography', 'Natural Resources', 'Cartography & GIS',
  ],
  philosophy: [
    'Formal & Informal Logic', 'Epistemology', 'Normative Ethics', 'Applied Ethics',
    'Political Philosophy', 'Philosophy of Mind', 'Metaphysics', 'Primary Text Analysis',
  ],
  sociology: [
    'Sociological Perspectives', 'Culture & Socialization', 'Social Stratification', 'Institutions & Organizations',
    'Urbanization & Change', 'Research Design', 'Demography', 'Contemporary Issues',
  ],
  'data-science': [
    'Exploratory Data Analysis', 'Feature Engineering', 'Supervised Learning', 'Tree Ensembles',
    'Neural Networks', 'Model Evaluation', 'Unsupervised Clustering', 'MLOps & Deployment',
  ],
  cloud: [
    'Compute & Virtualization', 'Storage & Object Stores', 'Virtual Networking & DNS', 'Identity & Access (IAM)',
    'Serverless & Containers', 'High Availability & Scaling', 'Observability & Cost', 'Disaster Recovery',
  ],
  security: [
    'Security Principles & Risk', 'Cryptography Foundations', 'Network Security', 'Web & App Security',
    'Identity & Zero Trust', 'Cloud Security', 'Threat Detection & SIEM', 'Incident Response',
  ],
  reasoning: [
    'Argument Structure', 'Deductive & Inductive Logic', 'Flaw Detection', 'Strengthen & Weaken',
    'Assumption Identification', 'Inference & Paradox', 'Analytical Puzzles', 'Timed Passage Drills',
  ],
  quant: [
    'Number Properties', 'Percentages & Ratios', 'Rates, Work & Distance', 'Algebraic Equations',
    'Inequalities & Functions', 'Geometry & Mensuration', 'Counting & Probability', 'Data Interpretation',
  ],
  spanish: [
    'Core Grammar & Pronouns', 'Present & Past Tenses', 'Subjunctive Mood', 'Everyday Vocabulary',
    'Listening Comprehension', 'Reading Passages', 'Conversational Fluency', 'Writing Practice',
  ],
  french: [
    'Phonetics & Articles', 'Verb Conjugations', 'Past & Future Tenses', 'Core Vocabulary',
    'Listening Comprehension', 'Reading Passages', 'Idiomatic Expressions', 'Essay & Dialogue',
  ],
}

const GENERIC_TOPICS = [
  'Foundations & Terminology',
  'Core Principles',
  'Framework & Methods',
  'Applied Analysis',
  'Problem Solving & Cases',
  'Synthesis & Review',
]

const LESSON_STAGES = [
  'Introduction & Overview',
  'Core Concepts',
  'Worked Examples',
  'Practice & Applications',
  'Quick Revision',
]

const INSTRUCTORS = ['Dr. Patel', 'Prof. Chen', 'A. Rivera', 'M. Brooks', 'K. Nair', 'S. Lindqvist']

function hashString(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function slugifySubjectId(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return base || `subject-${Date.now()}`
}

export function createCustomSubject(name: string, indexHint = 0, topics?: string[]): Subject {
  const cleanName = name.trim()
  const cleanTopics = topics?.map((t) => t.trim()).filter(Boolean)
  const known = SUBJECT_LIBRARY.find(
    (s) => s.name.toLowerCase() === cleanName.toLowerCase() || s.id === slugifySubjectId(cleanName),
  )
  if (known) {
    return {
      id: known.id,
      name: cleanName,
      icon: known.icon,
      color: known.color,
      ...(cleanTopics && cleanTopics.length > 0 ? { topics: cleanTopics } : {}),
    }
  }
  const id = slugifySubjectId(cleanName)
  return {
    id,
    name: cleanName,
    icon: 'BookOpen',
    color: SHADES[indexHint % SHADES.length]!,
    ...(cleanTopics && cleanTopics.length > 0 ? { topics: cleanTopics } : {}),
  }
}

export function resolveSubjectsFromIds(ids: readonly SubjectId[]): Subject[] {
  const out: Subject[] = []
  for (const id of ids) {
    const lib = SUBJECT_LIBRARY.find((s) => s.id === id)
    if (lib) {
      out.push({ id: lib.id, name: lib.name, icon: lib.icon, color: lib.color })
      continue
    }
    const base = BASE_SUBJECTS.find((s) => s.id === id)
    if (base) out.push(base)
  }
  return out
}

export function buildCurriculumCatalog(
  examName: string,
  pickedSubjects: readonly Subject[],
): {
  subjects: Subject[]
  chapters: Chapter[]
  videos: Video[]
  tests: TestItem[]
  liveSessions: LiveSession[]
} {
  const subjects: Subject[] = pickedSubjects.length > 0
    ? pickedSubjects.map((s, idx) => ({
        id: s.id,
        name: s.name,
        icon: s.icon || 'BookOpen',
        color: s.color || SHADES[idx % SHADES.length]!,
        ...(s.topics && s.topics.length > 0 ? { topics: s.topics } : {}),
      }))
    : [...BASE_SUBJECTS]

  const chapters: Chapter[] = []
  const videos: Video[] = []

  subjects.forEach((sub) => {
    const customTopics = sub.topics?.map((t) => t.trim()).filter(Boolean)
    const existingChapters =
      !customTopics || customTopics.length === 0
        ? baseChapters.filter((c) => c.subjectId === sub.id)
        : []
    if (existingChapters.length > 0) {
      chapters.push(...existingChapters)
      videos.push(...baseVideos.filter((v) => v.subjectId === sub.id))
      return
    }

    const titles =
      customTopics && customTopics.length > 0
        ? customTopics
        : (EXTRA_CHAPTER_TITLES[sub.id] ??
          GENERIC_TOPICS.map((t, i) => (i === 0 ? `${sub.name}: ${t}` : t)))

    const seedBase = hashString(sub.id)
    titles.forEach((title, ci) => {
      const chapterId = `${sub.id}-c${ci + 1}`
      const durationMin = 85 + ((seedBase + ci * 31) % 110)
      chapters.push({
        id: chapterId,
        subjectId: sub.id,
        number: ci + 1,
        title,
        topicCount: 4,
        durationMin,
      })

      for (let vi = 0; vi < 4; vi++) {
        const inst = INSTRUCTORS[(seedBase + ci + vi) % INSTRUCTORS.length]!
        const durSec = (20 + ((seedBase + ci * 7 + vi * 13) % 35)) * 60
        videos.push({
          id: `${chapterId}-v${vi + 1}`,
          chapterId,
          subjectId: sub.id,
          number: vi + 1,
          title: `${title}: ${LESSON_STAGES[vi % LESSON_STAGES.length]}`,
          instructor: inst,
          durationSec: durSec,
        })
      }
    })
  })

  const cleanExam = examName.trim() || 'Study Track'
  const testTypes = [`${cleanExam} Mock`, 'Chapter Test', 'Full Syllabus', 'Timed Drill', 'Previous Year']
  const difficulties: TestItem['difficulty'][] = ['Easy', 'Moderate', 'Hard']

  const tests: TestItem[] = []
  const count = Math.max(18, subjects.length * 4)
  for (let i = 0; i < count; i++) {
    const type = testTypes[i % testTypes.length]!
    const sub = subjects[i % subjects.length]!
    const subjectLabel = type === 'Full Syllabus' ? 'Full Syllabus' : sub.name
    const deadlineHours = i % 5 === 0 ? 4 + (i % 18) : i % 4 === 0 ? 28 + (i % 36) : null
    tests.push({
      id: `test-${sub.id}-${i + 1}`,
      name:
        type === 'Previous Year'
          ? `${cleanExam} ${2021 + (i % 5)} ${subjectLabel} Paper`
          : `${type} ${String(i + 1).padStart(2, '0')} — ${subjectLabel}`,
      type,
      subject: subjectLabel,
      questionCount: type === 'Timed Drill' ? 30 : type === 'Chapter Test' ? 45 : 60,
      durationMin: type === 'Timed Drill' ? 45 : type === 'Chapter Test' ? 60 : 120,
      deadlineHours,
      difficulty: difficulties[i % difficulties.length]!,
    })
  }

  const liveSessions: LiveSession[] = subjects.slice(0, 5).map((sub, i) => {
    const firstCh = chapters.find((c) => c.subjectId === sub.id)
    return {
      id: `live-${sub.id}-${i + 1}`,
      subject: sub.name,
      topic: firstCh ? `${firstCh.title} — Live Problem Session` : `${sub.name} — Live Review`,
      instructor: INSTRUCTORS[i % INSTRUCTORS.length]!,
      startsInHours: i === 0 ? 0 : i * 3,
      viewers: i === 0 ? 420 : 0,
      isLive: i === 0,
    }
  })

  return { subjects, chapters, videos, tests, liveSessions }
}
