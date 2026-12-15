// WorkspaceHeader — top shell chrome bar spanning above the sidebar rail and
// main viewport. Features quick tab navigation, a URL-bar-style address &
// command omnibar capsule, and live study telemetry.
import { createMemo, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { goto, resolve } from '@/lib/navigation'
import { pathForTab } from '@/lib/routes'
import { computePlayerLevel } from '@/domain/game-progression'
import { openPalette } from '@/state/palette-state.solid'
import { playActionTick } from '@/lib/sound'
import { TAB_LABELS } from './SideRail'
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Lock,
  Search,
  Timer,
  Trophy,
} from '@/components/icons'

export default function WorkspaceHeader(): JSX.Element {
  const title = createMemo(() => TAB_LABELS[app.activeTab] ?? 'Project Delta')
  const routeSegment = createMemo(() => {
    const p = pathForTab(app.activeTab)
    return p === '/' ? '/quest-hub' : p
  })
  const levelInfo = createMemo(() => computePlayerLevel(app.points, app.streak))
  const daysLeft = createMemo(() => {
    const ts = new Date(app.customCountdownDate).getTime()
    return Number.isFinite(ts) ? Math.max(0, Math.ceil((ts - Date.now()) / 86_400_000)) : 0
  })
  const focusClock = createMemo(() => {
    const m = Math.floor(app.focusLeft / 60)
    const s = app.focusLeft % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  })

  function stepTab(dir: -1 | 1) {
    playActionTick(appStore.getState().soundEnabled)
    appStore.getState().cycleTab(dir)
  }

  function openTrophyRoom() {
    playActionTick(appStore.getState().soundEnabled)
    appStore.getState().setDashboardView('trophies')
    if (appStore.getState().activeTab !== 'home') {
      appStore.getState().syncActiveTab('home')
      goto(resolve('/'))
    }
  }

  return (
    <header class="hidden lg:flex items-center justify-between gap-4 h-12 px-3.5 shrink-0 select-none">
      {/* Left: shell navigation arrows + active page title */}
      <div class="flex items-center gap-2.5 min-w-0 shrink-0">
        <div class="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => stepTab(-1)}
            aria-label="Previous workspace"
            title="Previous workspace (Left arrow)"
            class="grid place-items-center size-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/[0.07] transition-colors"
          >
            <ChevronLeft class="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => stepTab(1)}
            aria-label="Next workspace"
            title="Next workspace (Right arrow)"
            class="grid place-items-center size-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/[0.07] transition-colors"
          >
            <ChevronRight class="size-3.5" aria-hidden="true" />
          </button>
        </div>

        <h1 class="font-heading text-[13.5px] font-semibold tracking-tight text-foreground/90 truncate">
          {title()}
        </h1>
      </div>

      {/* Center: URL-bar-like address & command omnibar */}
      <button
        type="button"
        onClick={() => {
          playActionTick(appStore.getState().soundEnabled)
          openPalette('topbar')
        }}
        aria-label="Open command bar and navigate workspaces (Ctrl+K)"
        class="flex-1 max-w-[460px] h-8 rounded-full bg-white/[0.045] ring-1 ring-white/[0.08] hover:bg-white/[0.075] hover:ring-white/[0.15] px-3 flex items-center justify-between gap-2.5 text-left transition-colors min-w-0"
      >
        <span class="flex items-center gap-2 min-w-0 text-[12px]">
          <Lock class="size-3 text-muted-foreground/75 shrink-0" aria-hidden="true" />
          <span class="font-mono truncate">
            <span class="text-muted-foreground">project-delta</span>
            <span class="text-foreground/90">{routeSegment()}</span>
          </span>
        </span>

        <span class="flex items-center gap-1.5 shrink-0 text-[11px] text-muted-foreground">
          <Search class="size-3" aria-hidden="true" />
          <kbd class="rounded bg-white/[0.07] px-1.5 py-0.5 text-[10.5px] font-medium text-white/65">
            ⌘K
          </kbd>
        </span>
      </button>

      {/* Right: live study HUD telemetry */}
      <div class="flex items-center gap-3 text-[12px] text-muted-foreground tabular-nums shrink-0">
        <Show when={app.focusRunning}>
          <a
            href={resolve(pathForTab('focus'))}
            class="flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1 text-primary font-medium hover:bg-white/[0.1] transition-colors whitespace-nowrap"
            title="Focus sprint running — click to open Focus Studio"
          >
            <Timer class="size-3.5 shrink-0" aria-hidden="true" />
            <span>{focusClock()}</span>
          </a>
        </Show>

        <span class="flex items-center gap-1.5 whitespace-nowrap" title="Daily study streak">
          <Flame class="size-3.5 text-primary shrink-0" aria-hidden="true" />
          <span class="text-foreground/90 font-medium">{app.streak}d streak</span>
        </span>

        <span aria-hidden="true" class="text-white/15">·</span>

        <span class="whitespace-nowrap hidden xl:inline" title="Today's study progress">
          <span class="text-foreground/90 font-medium">{app.hoursToday.toFixed(1)}</span> / {app.dailyGoalHours}h
        </span>

        <span aria-hidden="true" class="text-white/15 hidden xl:inline">·</span>

        <span class="whitespace-nowrap hidden xl:inline">
          {daysLeft()}d to {app.countdownLabel || app.profile.examName || 'Exam Day'}
        </span>

        <button
          type="button"
          onClick={openTrophyRoom}
          title={`${levelInfo().rankTitle} · ${levelInfo().xpIntoLevel}/${levelInfo().xpForNextLevel} XP to next level`}
          class="flex items-center gap-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] ring-1 ring-white/[0.07] px-2.5 py-1 text-[11.5px] font-semibold text-foreground transition-colors whitespace-nowrap shrink-0"
        >
          <Trophy class="size-3.5 text-primary shrink-0" aria-hidden="true" />
          <span>Lv. {levelInfo().level}</span>
          <span class="text-white/35">·</span>
          <span class="text-white/80 font-medium">{levelInfo().totalXp.toLocaleString()} XP</span>
        </button>
      </div>
    </header>
  )
}
