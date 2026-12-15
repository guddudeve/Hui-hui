// Onboarding — interactive in-app spotlight tour (no separate modal form).
// Directs users straight to the real workspace locations (Profile, Syllabus,
// Study Goals, Skill Tree), highlights the exact controls, and lets them fill
// in and learn every detail in place like a step-by-step puzzle.
import { createEffect, createMemo, createSignal, For, onSettled, Show, untrack } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { appStore, type TabId } from '@/state/store'
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  CircleDot,
  GraduationCap,
  Sparkles,
  Target,
  UserRound,
  X,
} from '@/components/icons'
import type { IconComponent } from '@/lib/icon-type'
import { playActionTick, playQuestClaimChime } from '@/lib/sound'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

interface GuideStep {
  id: string
  tab: TabId
  dashboardView?: 'quest'
  selector: string
  icon: IconComponent
  label: string
  title: string
  instruction: string
  hint: string
}

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'profile',
    tab: 'profile',
    selector: '[data-guide="profile-details"]',
    icon: UserRound,
    label: 'Clue 1 of 4',
    title: 'Fill in your profile & exam goal',
    instruction:
      'Enter your display name, the exact exam or learning goal you are studying for, your timeline, and bio right inside this Profile card.',
    hint: 'Click outside a field or press Tab to save each detail.',
  },
  {
    id: 'syllabus',
    tab: 'syllabus',
    selector: '[data-guide="syllabus-editor"]',
    icon: GraduationCap,
    label: 'Clue 2 of 4',
    title: 'Build your own subjects & chapters',
    instruction:
      'Add the subjects you study (and optional comma-separated topics) directly here in Syllabus. Lessons, tests, and your skill tree adapt instantly.',
    hint: 'Type a subject name above and press Enter or click Add subject.',
  },
  {
    id: 'goals',
    tab: 'profile',
    selector: '[data-guide="study-goals"]',
    icon: Target,
    label: 'Clue 3 of 4',
    title: 'Set your daily hours & target date',
    instruction:
      'Enter how many hours you aim to study per day, customize your countdown label, and pick your target date in Study Goals.',
    hint: 'Your daily hours power the goal ring, quests, and streak tracker.',
  },
  {
    id: 'skill-tree',
    tab: 'home',
    dashboardView: 'quest',
    selector: '[data-guide="skill-tree"]',
    icon: Sparkles,
    label: 'Final Step',
    title: 'Explore your live Skill Tree',
    instruction:
      'Everything you entered now powers this branching Skill Tree. Click any chapter node to inspect lessons or jump into study mode.',
    hint: 'You can reopen this guided tour anytime from Quest Hub or Settings.',
  },
]

interface RectBox {
  top: number
  left: number
  width: number
  height: number
  right: number
  bottom: number
}

function activeGuideSelector(): string {
  const s = appStore.getState()
  const idx = Math.max(0, Math.min(GUIDE_STEPS.length - 1, s.onboardingStep))
  return GUIDE_STEPS[idx]!.selector
}

export default function Onboarding(): JSX.Element {
  const [targetRect, setTargetRect] = createSignal<RectBox | null>(null)
  const [vw, setVw] = createSignal(typeof window !== 'undefined' ? window.innerWidth : 1280)
  const [vh, setVh] = createSignal(typeof window !== 'undefined' ? window.innerHeight : 800)

  // Baseline snapshots captured when the tour starts to detect step progress
  const [goalSnapshot, setGoalSnapshot] = createSignal<{
    hours: number
    label: string
    date: string
  } | null>(null)

  const stepIndex = createMemo(() =>
    Math.max(0, Math.min(GUIDE_STEPS.length - 1, app.onboardingStep)),
  )
  const current = createMemo(() => GUIDE_STEPS[stepIndex()]!)

  // Track baseline when onboarding opens (reads plain Zustand state — zero untracked Solid reads)
  createEffect(
    () => app.onboardingDone,
    (done) => {
      if (done) {
        setTargetRect(null)
        return
      }
      const s = appStore.getState()
      setGoalSnapshot({
        hours: s.dailyGoalHours,
        label: s.countdownLabel,
        date: s.customCountdownDate,
      })
    },
  )

  const stepSolved = createMemo(() => {
    const id = current().id
    if (id === 'profile') {
      return app.profile.name.trim().length > 0 && app.profile.examName.trim().length > 0
    }
    if (id === 'syllabus') {
      return app.customCurriculum && app.subjects.length > 0
    }
    if (id === 'goals') {
      const snap = goalSnapshot()
      if (!snap) return false
      return (
        app.dailyGoalHours !== snap.hours ||
        app.countdownLabel !== snap.label ||
        app.customCountdownDate !== snap.date
      )
    }
    return true
  })

  function measureTarget(selector: string, scrollIntoView = false): boolean {
    const el = document.querySelector(selector) as HTMLElement | null
    if (!el) return false
    if (scrollIntoView) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
    }
    const r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) return false
    setTargetRect({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
      right: r.right,
      bottom: r.bottom,
    })
    return true
  }

  // Navigate to the step's location only when the tour opens or the active step changes
  createEffect(
    () => ({ done: app.onboardingDone, idx: stepIndex() }),
    ({ done, idx }) => {
      if (done) return
      const step = GUIDE_STEPS[idx]!
      if (appStore.getState().activeTab !== step.tab) {
        appStore.getState().setTab(step.tab)
      }
      if (step.dashboardView && appStore.getState().dashboardView !== step.dashboardView) {
        appStore.getState().setDashboardView(step.dashboardView)
      }
    },
  )

  // Measure and spotlight the real DOM element whenever the matching workspace page is active
  createEffect(
    () => ({
      done: app.onboardingDone,
      idx: stepIndex(),
      tab: app.activeTab,
      dash: app.dashboardView,
    }),
    ({ done, idx, tab, dash }) => {
      if (done) return
      const step = GUIDE_STEPS[idx]!
      if (tab !== step.tab || (step.dashboardView && dash !== step.dashboardView)) {
        setTargetRect(null)
        return
      }

      const selector = step.selector
      let cancelled = false
      let tries = 0
      let scrolledOnce = false
      let rafId = 0
      let pollId = 0
      let ro: ResizeObserver | undefined

      const sync = () => {
        if (cancelled) return
        const found = measureTarget(selector, !scrolledOnce)
        if (found) {
          if (!scrolledOnce) {
            scrolledOnce = true
            const el = document.querySelector(selector) as HTMLElement | null
            if (el && typeof ResizeObserver !== 'undefined') {
              ro = new ResizeObserver(() => measureTarget(selector, false))
              ro.observe(el)
            }
          }
          return
        }
        if (tries < 25) {
          tries++
          pollId = window.setTimeout(sync, 45)
        }
      }

      // Smoothly re-measure during smooth scroll animations for ~650ms
      const startTrack = performance.now()
      const trackScrollFrame = () => {
        if (cancelled) return
        measureTarget(selector, false)
        if (performance.now() - startTrack < 700) {
          rafId = requestAnimationFrame(trackScrollFrame)
        }
      }

      pollId = window.setTimeout(() => {
        sync()
        rafId = requestAnimationFrame(trackScrollFrame)
      }, 40)

      return () => {
        cancelled = true
        window.clearTimeout(pollId)
        cancelAnimationFrame(rafId)
        ro?.disconnect()
      }
    },
  )

  onSettled(() => {
    const onResize = () => {
      setVw(window.innerWidth)
      setVh(window.innerHeight)
      if (!appStore.getState().onboardingDone) measureTarget(activeGuideSelector(), false)
    }
    const onScroll = () => {
      if (!appStore.getState().onboardingDone) measureTarget(activeGuideSelector(), false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !appStore.getState().onboardingDone) finishTour(false)
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('keydown', onKey)
    }
  })

  // Smart non-overlapping floating position for the coach card
  const cardStyle = createMemo(() => {
    const rect = targetRect()
    const width = vw()
    const height = vh()
    const cardW = Math.min(360, width - 24)
    const cardH = 248
    const pad = 16

    if (!rect) {
      return `bottom: 20px; right: 20px; width: ${cardW}px;`
    }

    if (width < 768) {
      const targetInBottom = rect.top > height * 0.45
      return targetInBottom
        ? `top: 16px; left: 12px; width: ${width - 24}px;`
        : `bottom: 16px; left: 12px; width: ${width - 24}px;`
    }

    // Prefer right side if room exists
    if (rect.right + pad + cardW <= width - 12) {
      const top = Math.max(16, Math.min(height - cardH - 16, rect.top))
      return `top: ${Math.round(top)}px; left: ${Math.round(rect.right + pad)}px; width: ${cardW}px;`
    }

    // Else try left side
    if (rect.left - pad - cardW >= 12) {
      const top = Math.max(16, Math.min(height - cardH - 16, rect.top))
      return `top: ${Math.round(top)}px; left: ${Math.round(rect.left - pad - cardW)}px; width: ${cardW}px;`
    }

    // Else try below
    if (rect.bottom + pad + cardH <= height - 12) {
      const left = Math.max(12, Math.min(width - cardW - 12, rect.left))
      return `top: ${Math.round(rect.bottom + pad)}px; left: ${Math.round(left)}px; width: ${cardW}px;`
    }

    // Else try above
    if (rect.top - pad - cardH >= 12) {
      const left = Math.max(12, Math.min(width - cardW - 12, rect.left))
      return `top: ${Math.round(rect.top - pad - cardH)}px; left: ${Math.round(left)}px; width: ${cardW}px;`
    }

    return `bottom: 18px; right: 18px; width: ${cardW}px;`
  })

  function goToStep(idx: number) {
    playActionTick(appStore.getState().soundEnabled)
    setTargetRect(null)
    appStore.getState().openOnboarding(Math.max(0, Math.min(GUIDE_STEPS.length - 1, idx)))
  }

  function finishTour(completed: boolean) {
    const sound = appStore.getState().soundEnabled
    if (completed) {
      playQuestClaimChime(sound)
      toast('Workspace ready', {
        description: 'You can update your profile, syllabus, or goals anytime.',
      })
    } else {
      playActionTick(sound)
    }
    appStore.getState().finishOnboarding()
  }

  function handleNext() {
    const idx = untrack(() => stepIndex())
    if (idx < GUIDE_STEPS.length - 1) {
      goToStep(idx + 1)
    } else {
      finishTour(true)
    }
  }

  function focusHighlightedArea() {
    playActionTick(appStore.getState().soundEnabled)
    const step = untrack(() => current())
    if (appStore.getState().activeTab !== step.tab) {
      appStore.getState().setTab(step.tab)
    }
    if (step.dashboardView && appStore.getState().dashboardView !== step.dashboardView) {
      appStore.getState().setDashboardView(step.dashboardView)
    }
    window.setTimeout(() => {
      const el = document.querySelector(step.selector) as HTMLElement | null
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
      const firstInput = el.querySelector('input, textarea, button') as HTMLElement | null
      firstInput?.focus({ preventScroll: true })
      window.setTimeout(() => measureTarget(step.selector, false), 320)
    }, 60)
  }

  return (
    <Show when={!app.onboardingDone}>
      {/* Non-blocking spotlight overlay: dims surroundings while keeping target 100% interactive */}
      <div class="pointer-events-none fixed inset-0 z-[115] overflow-hidden" aria-hidden="true">
        <Show
          when={targetRect()}
          fallback={<div class="absolute inset-0 bg-black/45 transition-opacity duration-300" />}
        >
          {(r) => (
            <div
              class="absolute rounded-2xl transition-all duration-300 ease-out"
              style={`top: ${Math.round(r().top - 6)}px; left: ${Math.round(r().left - 6)}px; width: ${Math.round(r().width + 12)}px; height: ${Math.round(r().height + 12)}px; box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.56), 0 0 28px rgba(255, 255, 255, 0.14); border: 2px solid var(--tint-signal);`}
            />
          )}
        </Show>
      </div>

      {/* Floating interactive coach-mark card */}
      <aside
        role="dialog"
        aria-label={current().title}
        style={cardStyle()}
        class="pointer-events-auto fixed z-[120] glass-strong rounded-2xl elev-3 border border-white/15 p-4 sm:p-5 transition-all duration-300 ease-out"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <Show when={current().icon} keyed>
              {(StepIcon) => (
                <div class="grid place-items-center size-8 rounded-xl bg-primary text-primary-foreground shrink-0">
                  <StepIcon class="size-4" aria-hidden="true" />
                </div>
              )}
            </Show>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  {current().label}
                </span>
                <Show
                  when={stepSolved()}
                  fallback={
                    <span class="inline-flex items-center gap-1 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                      <CircleDot class="size-2.5" aria-hidden="true" />
                      Try it here
                    </span>
                  }
                >
                  <span class="inline-flex items-center gap-1 rounded-md bg-primary/15 px-1.5 py-0.5 text-[10.5px] font-medium text-primary">
                    <CheckCircle2 class="size-2.5" aria-hidden="true" />
                    Solved
                  </span>
                </Show>
              </div>
              <h3 class="text-sm font-semibold tracking-tight text-foreground mt-0.5">
                {current().title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => finishTour(false)}
            aria-label="Close setup guide"
            class="grid place-items-center size-7 rounded-full text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors shrink-0"
          >
            <X class="size-3.5" aria-hidden="true" />
          </button>
        </div>

        <p class="text-[12.5px] text-foreground/90 leading-relaxed mt-3">
          {current().instruction}
        </p>
        <p class="text-[11.5px] text-muted-foreground mt-1.5 leading-relaxed">
          {current().hint}
        </p>

        <div class="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={focusHighlightedArea}
            class="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-primary hover:underline"
          >
            <BookOpenCheck class="size-3.5" aria-hidden="true" />
            <span>Focus highlighted area</span>
          </button>

          <div class="flex items-center gap-1">
            <For each={GUIDE_STEPS}>
              {(st, idx) => (
                <button
                  type="button"
                  onClick={() => goToStep(idx())}
                  aria-label={`Jump to ${st.title}`}
                  class={cn(
                    'h-1.5 rounded-full transition-all',
                    idx() === stepIndex() ? 'w-5 bg-primary' : 'w-1.5 bg-white/20 hover:bg-white/40',
                  )}
                />
              )}
            </For>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => finishTour(false)}
            class="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Skip tour
          </button>

          <div class="flex items-center gap-1.5">
            <Show when={stepIndex() > 0}>
              <button
                type="button"
                onClick={() => goToStep(stepIndex() - 1)}
                class="rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-white/[0.06] transition-colors"
              >
                Back
              </button>
            </Show>
            <button
              type="button"
              onClick={handleNext}
              class="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <span>{stepIndex() < GUIDE_STEPS.length - 1 ? 'Next clue' : 'Finish'}</span>
              <ArrowRight class="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>
    </Show>
  )
}
