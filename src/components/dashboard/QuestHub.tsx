// QuestHub — gamified primary Dashboard view. Surfaces Player Rank/XP bar,
// interactive Daily Streak counter + 7-day cadence strip, Recommended Next
// Mission, claimable Daily Quests, Focus Sprint timer, Exam Milestone,
// interactive branching Skill Tree, Closest Trophies, and Recent Activity.
import { createMemo, For, Show, untrack } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app, derived } from '@/state/store.solid'
import { appStore } from '@/state/store'
import {
  buildDailyQuests,
  buildSkillTree,
  computePlayerLevel,
  pickRecommendedAction,
  type DailyQuest,
} from '@/domain/game-progression'
import { ensureCatalog, selectCourse, selectLecture } from '@/services/learning/learning.service.solid'
import { useLiveAchievements } from '@/components/use-achievements.solid'
import { GlassCard, ProgressRing } from '@/components/ui'
import SkillTree from './SkillTree'
import { playActionTick, playQuestClaimChime } from '@/lib/sound'
import { cn } from '@/lib/utils'
import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Zap,
} from '@/components/icons'

const LEN_PRESETS = [15, 25, 45] as const
const WEEK_DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const
const TODAY_WEEK_IDX = (new Date().getDay() + 6) % 7

function todayDateKey(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatTimeAgo(minutesAgo: number): string {
  if (minutesAgo <= 0) return 'Just now'
  if (minutesAgo < 60) return `${minutesAgo}m ago`
  const h = Math.floor(minutesAgo / 60)
  return `${h}h ago`
}

export default function QuestHub(): JSX.Element {
  const liveAchievements = useLiveAchievements()

  const firstName = createMemo(() => app.profile.name.trim().split(/\s+/)[0] || 'Scholar')
  const levelInfo = createMemo(() => computePlayerLevel(app.points, app.streak))
  const claimedToday = createMemo(() => app.claimedQuestsByDate[todayDateKey()] ?? [])

  const quests = createMemo(() =>
    buildDailyQuests({
      hoursToday: app.hoursToday,
      dailyGoalHours: app.dailyGoalHours,
      focusSessionsToday: app.focusSessionsToday,
      history: app.history,
      notes: app.notes,
      claimedTodayIds: claimedToday(),
    }),
  )

  const skills = createMemo(() => {
    const _hydrated = app.contentHydrated
    const _subLen = app.subjects.length
    const vp = app.videoProgress
    const subjectProgress = { ...derived.subjectProgress }
    void _hydrated
    void _subLen
    return buildSkillTree(app.subjects, app.chapters, app.videos, vp, subjectProgress)
  })

  const recommended = createMemo(() => pickRecommendedAction(quests(), skills()))

  const completedQuestCount = createMemo(() => quests().filter((q) => q.completed).length)

  const upcomingTrophies = createMemo(() =>
    [...liveAchievements.list]
      .filter((a) => !a.earned)
      .sort((a, b) => b.progress - a.progress)
      .slice(0, 3),
  )

  const daysToExam = createMemo(() => {
    const ts = new Date(app.customCountdownDate).getTime()
    return Number.isFinite(ts) ? Math.max(0, Math.ceil((ts - Date.now()) / 86_400_000)) : 0
  })

  const dailyEnergyPct = createMemo(() =>
    Math.min(100, Math.round((app.hoursToday / Math.max(1, app.dailyGoalHours)) * 100)),
  )

  const focusTotalSec = createMemo(() => app.focusLenMin * 60)
  const focusProgress = createMemo(() =>
    focusTotalSec() > 0 ? Math.max(0, 1 - app.focusLeft / focusTotalSec()) : 0,
  )
  const focusClock = createMemo(() => {
    const mm = Math.floor(app.focusLeft / 60)
    const ss = app.focusLeft % 60
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
  })

  async function launchRecommended() {
    const rec = recommended()
    if (rec.claimQuestId && rec.claimQuestTitle && rec.claimRewardXp) {
      playQuestClaimChime(app.soundEnabled)
      appStore.getState().claimQuestReward(rec.claimQuestId, rec.claimQuestTitle, rec.claimRewardXp)
      return
    }
    playActionTick(app.soundEnabled)
    if (rec.videoId) {
      await ensureCatalog('delta-local')
      selectLecture('delta-local', rec.videoId)
    } else if (rec.subjectId) {
      await ensureCatalog('delta-local')
      selectCourse('delta-local', rec.subjectId)
    }
    app.setTab(rec.route)
  }

  function claimQuest(q: DailyQuest) {
    if (!q.completed || q.claimed) return
    playQuestClaimChime(app.soundEnabled)
    appStore.getState().claimQuestReward(q.id, q.title, q.rewardXp)
  }

  function launchQuestRoute(q: DailyQuest) {
    playActionTick(app.soundEnabled)
    app.setTab(q.route)
  }

  function toggleQuickFocus() {
    playActionTick(app.soundEnabled)
    if (app.focusRunning) appStore.getState().pauseFocus()
    else appStore.getState().startFocus()
  }

  function toggleWeekdayCadence(idx: number) {
    playActionTick(app.soundEnabled)
    const next = [...app.streakWeek]
    next[idx] = !next[idx]
    appStore.getState().setStreakWeek(next)
  }

  return (
    <div class="flex flex-col gap-5">
      {/* 1. HERO BAND: Player Rank / XP Progression + Recommended Next Mission */}
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <GlassCard class="lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-5 relative overflow-hidden">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground mb-1.5">
                <Show when={app.profile.batch.trim()}>
                  <span class="font-medium text-foreground/85">{app.profile.batch}</span>
                  <span aria-hidden="true">·</span>
                </Show>
                <span>{app.profile.examName || 'Set your exam or goal'}</span>
                <Show when={app.profile.targetYear.trim()}>
                  <span aria-hidden="true">·</span>
                  <span>Target {app.profile.targetYear}</span>
                </Show>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    playActionTick(app.soundEnabled)
                    appStore.getState().openOnboarding(0)
                  }}
                  class="text-primary hover:underline font-medium"
                >
                  Guided setup
                </button>
              </div>
              <h2 class="font-heading text-2xl sm:text-[28px] font-semibold tracking-tight text-foreground text-balance">
                Welcome back, {firstName()}
              </h2>
            </div>

            <div class="flex items-center gap-2.5 shrink-0 pt-0.5">
              <span class="grid place-items-center size-9 rounded-lg bg-white/[0.07] text-primary shrink-0">
                <Crown class="size-4.5" aria-hidden="true" />
              </span>
              <div class="text-right">
                <p class="text-[13.5px] font-semibold text-foreground tabular-nums leading-tight">
                  Level {levelInfo().level} · {levelInfo().rankTitle}
                </p>
                <p class="text-[12px] text-muted-foreground tabular-nums">
                  {levelInfo().streakMultiplier}x streak bonus active
                </p>
              </div>
            </div>
          </div>

          {/* XP Level Progression Bar */}
          <div class="py-3 border-y border-white/[0.07]">
            <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div class="flex items-center gap-2 text-[13px] tabular-nums">
                <Zap class="size-4 text-primary shrink-0" aria-hidden="true" />
                <span class="font-semibold text-foreground">
                  {levelInfo().totalXp.toLocaleString()} XP
                </span>
                <Show when={app.pointsToday > 0}>
                  <span class="text-muted-foreground">
                    · +{app.pointsToday} XP earned today
                  </span>
                </Show>
              </div>
              <span class="text-[12.5px] text-muted-foreground tabular-nums">
                {levelInfo().xpIntoLevel} / {levelInfo().xpForNextLevel} XP to Level {levelInfo().level + 1}
                <Show when={levelInfo().nextRankTitle}>
                  {(nextRank) => <span class="hidden sm:inline"> ({nextRank()})</span>}
                </Show>
              </span>
            </div>

            <div
              class="h-2.5 w-full rounded-full bg-white/[0.08] overflow-hidden"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={levelInfo().progressPct}
              aria-valuetext={`${levelInfo().progressPct}%`}
              aria-label={`Level ${levelInfo().level} experience progress`}
            >
              <div
                class="h-full rounded-full transition-[width] duration-500"
                style={`width: ${levelInfo().progressPct}%; background: var(--tint-signal)`}
              ></div>
            </div>
          </div>

          {/* Player Streak Counter, Daily Energy & Trophy Standing */}
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="flex flex-col justify-between gap-2 rounded-xl bg-white/[0.03] px-4 py-3">
              <div class="flex items-center justify-between gap-2">
                <span class="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                  <Flame class="size-3.5 text-primary shrink-0" aria-hidden="true" />
                  Daily Streak
                </span>
                <span class="text-[14px] font-semibold text-foreground tabular-nums">
                  {app.streak} days
                </span>
              </div>
              <div class="grid grid-cols-7 gap-1" role="group" aria-label="Weekly study cadence">
                <For each={WEEK_DAYS}>
                  {(day, i) => {
                    const active = () => Boolean(app.streakWeek[i()])
                    const isToday = untrack(i) === TODAY_WEEK_IDX
                    return (
                      <button
                        type="button"
                        onClick={() => toggleWeekdayCadence(i())}
                        aria-pressed={active() ? 'true' : 'false'}
                        aria-label={`Toggle ${day} study day`}
                        class={cn(
                          'flex flex-col items-center justify-center rounded-md py-1 text-[10.5px] font-medium transition-colors',
                          active()
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-white/[0.06] text-muted-foreground hover:bg-white/[0.12]',
                          isToday && 'ring-1 ring-white/60',
                        )}
                      >
                        {day}
                      </button>
                    )
                  }}
                </For>
              </div>
            </div>

            <div class="flex flex-col justify-between gap-2 rounded-xl bg-white/[0.03] px-4 py-3">
              <div class="flex items-center justify-between gap-2">
                <span class="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                  <Clock class="size-3.5 text-primary shrink-0" aria-hidden="true" />
                  Daily Energy
                </span>
                <span class="text-[14px] font-semibold text-foreground tabular-nums">
                  {app.hoursToday.toFixed(1)} / {app.dailyGoalHours}h
                </span>
              </div>
              <div class="flex items-center gap-2.5">
                <div class="flex-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    class="h-full rounded-full transition-[width] duration-500"
                    style={`width: ${dailyEnergyPct()}%; background: var(--tint-signal)`}
                  ></div>
                </div>
                <span class="text-[11.5px] text-muted-foreground tabular-nums">
                  {dailyEnergyPct()}%
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                playActionTick(app.soundEnabled)
                appStore.getState().setDashboardView('trophies')
              }}
              class="rounded-xl bg-white/[0.03] hover:bg-white/[0.07] transition-colors px-4 py-3 flex flex-col justify-between gap-2 text-left"
            >
              <div class="flex items-center justify-between gap-2 w-full">
                <span class="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                  <Trophy class="size-3.5 text-primary shrink-0" aria-hidden="true" />
                  Badges Earned
                </span>
                <ChevronRight class="size-3.5 text-muted-foreground" aria-hidden="true" />
              </div>
              <div class="flex items-baseline justify-between gap-2 w-full">
                <span class="text-[14px] font-semibold text-foreground tabular-nums">
                  {liveAchievements.earnedCount} / {liveAchievements.list.length} unlocked
                </span>
                <span class="text-[11.5px] text-muted-foreground">Trophy Room</span>
              </div>
            </button>
          </div>
        </GlassCard>

        {/* Primary Recommended Next Mission Card (Single Dominant Focal CTA) */}
        <GlassCard
          strong
          class="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-5 ring-1 ring-white/12"
        >
          <div class="flex flex-col gap-2">
            <span class="flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
              <Sparkles class="size-3.5 text-primary shrink-0" aria-hidden="true" />
              <span>Recommended Next Mission</span>
            </span>
            <h3 class="font-heading text-lg font-semibold leading-snug tracking-tight text-foreground text-balance">
              {recommended().title}
            </h3>
            <p class="text-[13px] text-muted-foreground leading-relaxed">
              {recommended().subtitle}
            </p>
          </div>

          <div class="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => void launchRecommended()}
              class="w-full flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-[13.5px] font-semibold elev-1 transition-transform hover:scale-[1.01] active:scale-[0.99] whitespace-nowrap"
              style="background: var(--tint-signal); color: var(--tint-signal-foreground)"
            >
              <span>{recommended().ctaLabel}</span>
              <ArrowRight class="size-4 shrink-0" aria-hidden="true" />
            </button>

            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  playActionTick(app.soundEnabled)
                  app.setTab('tests')
                }}
                class="rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 text-[12.5px] font-medium text-foreground/85 transition-colors whitespace-nowrap"
              >
                Practice Test
              </button>
              <button
                type="button"
                onClick={() => {
                  playActionTick(app.soundEnabled)
                  app.setTab('syllabus')
                }}
                class="rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 text-[12.5px] font-medium text-foreground/85 transition-colors whitespace-nowrap"
              >
                Syllabus Map
              </button>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* 2. QUESTS & ACTION STUDIO BAND */}
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Daily Quests */}
        <GlassCard class="lg:col-span-7 p-5 sm:p-6 flex flex-col gap-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span class="grid place-items-center size-8 rounded-lg bg-white/[0.07] text-primary">
                <Target class="size-4" aria-hidden="true" />
              </span>
              <div>
                <h3 class="text-base font-semibold tracking-tight text-foreground">Daily Quests</h3>
                <p class="text-[12.5px] text-muted-foreground tabular-nums">
                  {completedQuestCount()} of {quests().length} completed today · collect XP bounties
                </p>
              </div>
            </div>
          </div>

          <div class="divide-y divide-white/[0.07]">
            <For each={quests()} keyed={(q) => q.id}>
              {(q) => (
                <div class="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div class="min-w-0 flex-1 flex flex-col gap-1.5">
                    <div class="flex flex-wrap items-center gap-2 text-[13.5px]">
                      <span class="font-semibold text-foreground">{q().title}</span>
                      <span aria-hidden="true" class="text-muted-foreground">·</span>
                      <span class="text-[12.5px] font-medium text-primary tabular-nums whitespace-nowrap">
                        +{q().rewardXp} XP
                      </span>
                    </div>
                    <p class="text-[12.5px] text-muted-foreground">{q().subtitle}</p>
                    <div class="flex items-center gap-3 pt-0.5">
                      <div class="flex-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          class="h-full rounded-full transition-[width] duration-500"
                          style={`width: ${q().progressPct}%; background: var(--tint-signal)`}
                        ></div>
                      </div>
                      <span class="text-[12px] text-muted-foreground tabular-nums whitespace-nowrap">
                        {q().current} / {q().target} {q().unit}
                      </span>
                    </div>
                  </div>

                  <div class="shrink-0 flex items-center justify-end">
                    <Show
                      when={q().claimed}
                      fallback={
                        <Show
                          when={q().completed}
                          fallback={
                            <button
                              type="button"
                              onClick={() => launchQuestRoute(q())}
                              aria-label={`${q().actionLabel} for ${q().title}`}
                              class="flex items-center gap-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] px-3.5 py-2 text-[12.5px] font-medium text-foreground transition-colors whitespace-nowrap shrink-0"
                            >
                              <span>{q().actionLabel}</span>
                              <ArrowRight class="size-3.5 shrink-0" aria-hidden="true" />
                            </button>
                          }
                        >
                          <button
                            type="button"
                            onClick={() => claimQuest(q())}
                            class="flex items-center gap-1.5 rounded-lg px-4 py-2 text-[12.5px] font-semibold elev-1 transition-transform hover:scale-[1.02] active:scale-95 whitespace-nowrap shrink-0"
                            style="background: var(--tint-signal); color: var(--tint-signal-foreground)"
                          >
                            <Sparkles class="size-3.5 shrink-0" aria-hidden="true" />
                            <span>Claim +{q().rewardXp} XP</span>
                          </button>
                        </Show>
                      }
                    >
                      <span class="flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground whitespace-nowrap px-2">
                        <CheckCircle2 class="size-4 text-primary shrink-0" aria-hidden="true" />
                        Claimed
                      </span>
                    </Show>
                  </div>
                </div>
              )}
            </For>
          </div>
        </GlassCard>

        {/* Right Stack: Quick Focus Sprint + Exam Milestone */}
        <div class="lg:col-span-5 flex flex-col gap-4">
          <GlassCard class="p-5 sm:p-6 flex flex-col gap-5 flex-1">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <Timer class="size-4 text-primary shrink-0" aria-hidden="true" />
                <h3 class="text-base font-semibold tracking-tight text-foreground">Focus Sprint</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  playActionTick(app.soundEnabled)
                  app.setTab('focus')
                }}
                class="text-[12.5px] font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 whitespace-nowrap"
              >
                Full Studio <ChevronRight class="size-3.5" aria-hidden="true" />
              </button>
            </div>

            <div class="my-auto flex flex-col sm:flex-row items-center gap-5 py-2">
              <ProgressRing value={focusProgress()} size={118} stroke={8}>
                <div class="text-center">
                  <span class="block text-xl font-semibold tabular-nums tracking-tight">
                    {focusClock()}
                  </span>
                  <span class="block text-[11.5px] text-muted-foreground">
                    {app.focusRunning ? 'Running' : 'Ready'}
                  </span>
                </div>
              </ProgressRing>

              <div class="flex-1 min-w-0 w-full flex flex-col gap-3">
                <div class="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={toggleQuickFocus}
                    class="flex items-center gap-1.5 rounded-lg px-4 py-2 text-[12.5px] font-semibold elev-1 transition-transform hover:scale-[1.02] active:scale-95 whitespace-nowrap shrink-0"
                    style="background: var(--tint-signal); color: var(--tint-signal-foreground)"
                  >
                    <Show
                      when={app.focusRunning}
                      fallback={<Play class="size-3.5 fill-current shrink-0" aria-hidden="true" />}
                    >
                      <Pause class="size-3.5 fill-current shrink-0" aria-hidden="true" />
                    </Show>
                    <span>
                      {app.focusRunning
                        ? 'Pause'
                        : app.focusLeft < focusTotalSec()
                          ? 'Resume'
                          : 'Start Sprint'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playActionTick(app.soundEnabled)
                      appStore.getState().resetFocus()
                    }}
                    aria-label="Reset focus timer"
                    class="grid place-items-center size-9 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-muted-foreground hover:text-foreground transition-colors shrink-0"
                  >
                    <RotateCcw class="size-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div class="flex items-center gap-1.5 flex-wrap">
                  <For each={LEN_PRESETS}>
                    {(min) => (
                      <button
                        type="button"
                        disabled={app.focusRunning}
                        onClick={() => {
                          playActionTick(app.soundEnabled)
                          appStore.getState().setFocusLen(min)
                        }}
                        class={cn(
                          'rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors tabular-nums disabled:opacity-45',
                          app.focusLenMin === min
                            ? 'bg-white text-black'
                            : 'bg-white/[0.06] text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {min}m
                      </button>
                    )}
                  </For>
                  <span class="ml-auto text-[12px] text-muted-foreground tabular-nums">
                    {app.focusSessionsToday} done today
                  </span>
                </div>
              </div>
            </div>

            <p class="text-[12px] text-muted-foreground border-t border-white/[0.06] pt-3">
              Completed sprints credit Daily Energy and advance your Deep Focus quest.
            </p>
          </GlassCard>

          <GlassCard class="p-5 flex items-center justify-between gap-4">
            <div class="flex items-center gap-3 min-w-0">
              <span class="grid place-items-center size-10 rounded-lg bg-white/[0.07] text-primary shrink-0">
                <Calendar class="size-4.5" aria-hidden="true" />
              </span>
              <div class="min-w-0">
                <p class="text-[12px] text-muted-foreground">Target Milestone</p>
                <p class="text-sm font-semibold text-foreground truncate">{app.countdownLabel || app.profile.examName || 'Exam Day'}</p>
                <p class="text-[12px] text-muted-foreground tabular-nums">
                  {daysToExam()} days remaining · {app.customCountdownDate || 'No date set'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                playActionTick(app.soundEnabled)
                app.setTab('analytics')
              }}
              class="rounded-lg bg-white/[0.07] hover:bg-white/[0.14] px-3.5 py-2 text-[12.5px] font-medium text-foreground transition-colors whitespace-nowrap shrink-0"
            >
              Analytics
            </button>
          </GlassCard>
        </div>
      </div>

      {/* 3. INTERACTIVE BRANCHING SKILL MASTERY TREE */}
      <div data-guide="skill-tree">
        <SkillTree />
      </div>

      {/* 4. CLOSEST BADGES & RECENT ACTIVITY */}
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <GlassCard class="lg:col-span-6 p-5 flex flex-col gap-3.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Award class="size-4 text-primary shrink-0" aria-hidden="true" />
              <h3 class="text-sm font-semibold tracking-tight text-foreground">Closest Badges</h3>
            </div>
            <button
              type="button"
              onClick={() => {
                playActionTick(app.soundEnabled)
                appStore.getState().setDashboardView('trophies')
              }}
              class="text-[12.5px] font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 whitespace-nowrap"
            >
              View All <ChevronRight class="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <Show
            when={upcomingTrophies().length > 0}
            fallback={
              <p class="text-[13px] text-muted-foreground py-2">
                All tracked badges unlocked. Visit the Trophy Room to inspect your collection.
              </p>
            }
          >
            <div class="divide-y divide-white/[0.06]">
              <For each={upcomingTrophies()} keyed={(a) => a.id}>
                {(a) => {
                  const pct = () => Math.round(a().progress * 100)
                  return (
                    <div class="py-3 first:pt-1 last:pb-1 flex flex-col gap-1.5">
                      <div class="flex items-center justify-between gap-2">
                        <div class="min-w-0 flex items-center gap-2">
                          <span class="text-[13px] font-medium text-foreground truncate">
                            {a().title}
                          </span>
                          <span class="text-[12px] text-muted-foreground whitespace-nowrap">
                            · {a().rarity}
                          </span>
                        </div>
                        <span class="text-[12px] text-muted-foreground tabular-nums shrink-0">
                          {pct()}%
                        </span>
                      </div>
                      <p class="text-[12px] text-muted-foreground truncate">
                        {a().description}
                      </p>
                      <div class="h-1 w-full rounded-full bg-white/[0.07] overflow-hidden mt-1">
                        <div
                          class="h-full rounded-full"
                          style={`width: ${pct()}%; background: var(--tint-signal)`}
                        ></div>
                      </div>
                    </div>
                  )
                }}
              </For>
            </div>
          </Show>
        </GlassCard>

        <GlassCard class="lg:col-span-6 p-5 flex flex-col gap-3.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Sparkles class="size-4 text-primary shrink-0" aria-hidden="true" />
              <h3 class="text-sm font-semibold tracking-tight text-foreground">Recent Activity</h3>
            </div>
            <button
              type="button"
              onClick={() => {
                playActionTick(app.soundEnabled)
                app.setTab('notes')
              }}
              class="text-[12.5px] font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 whitespace-nowrap"
            >
              Open Notes <ChevronRight class="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <Show
            when={app.activity.length > 0}
            fallback={
              <p class="text-[13px] text-muted-foreground py-2">
                Complete a lesson, focus sprint, or test to record activity here.
              </p>
            }
          >
            <div class="divide-y divide-white/[0.06]">
              <For each={app.activity.slice(0, 4)} keyed={(item) => item.id}>
                {(item) => (
                  <div class="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3">
                    <span class="text-[13px] text-foreground/90 truncate">{item().label}</span>
                    <span class="text-[12px] text-muted-foreground tabular-nums whitespace-nowrap shrink-0">
                      {formatTimeAgo(item().minutesAgo)}
                    </span>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </GlassCard>
      </div>
    </div>
  )
}
