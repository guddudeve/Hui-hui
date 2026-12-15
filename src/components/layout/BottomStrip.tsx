// BottomStrip — desktop status bar showing player rank, date, study
// timeline dots, contextual live focus timer, streak combo, daily energy,
// and exam countdown. Cleanly omits version/telemetry badges.
import { createMemo, createSignal, onSettled, Show, For } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { cn } from '@/lib/utils'
import { resolve } from '@/lib/navigation'
import { pathForTab } from '@/lib/routes'
import { computePlayerLevel } from '@/domain/game-progression'
import { Flame, Trophy, Timer, WifiOff } from '@/components/icons'

const DOTS = 32

function dotClass(minutes: number, isToday: boolean): string {
  if (minutes < 0) return 'bg-white/[0.06]'
  if (isToday) return 'bg-cream'
  if (minutes <= 0) return 'bg-white/[0.13]'
  if (minutes < 30) return 'bg-white/30'
  if (minutes < 60) return 'bg-white/50'
  if (minutes < 90) return 'bg-white/75'
  return 'bg-white'
}

export default function BottomStrip(): JSX.Element {
  const streak = createMemo(() => app.streak)
  const hoursToday = createMemo(() => app.hoursToday)
  const dailyGoalHours = createMemo(() => app.dailyGoalHours)
  const studyHeatmap = createMemo(() => app.studyHeatmap)
  const countdownLabel = createMemo(() => app.countdownLabel)
  const countdownDate = createMemo(() => app.customCountdownDate)
  const levelInfo = createMemo(() => computePlayerLevel(app.points, app.streak))

  const focusRunning = createMemo(() => app.focusRunning)
  const focusClock = createMemo(() => {
    const m = Math.floor(app.focusLeft / 60)
    const s = app.focusLeft % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  })

  const [online, setOnline] = createSignal(true)
  onSettled(() => {
    setOnline(navigator.onLine)
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  })

  const cells = createMemo(() => studyHeatmap().slice(-DOTS))
  const dots = createMemo(() =>
    cells().length
      ? cells()
      : Array.from({ length: DOTS }, (_, i) => ({ date: `placeholder-${i}`, minutes: -1 })),
  )

  const daysLeft = createMemo(() =>
    Math.max(0, Math.ceil((new Date(countdownDate()).getTime() - Date.now()) / 86_400_000)),
  )
  const goalPct = createMemo(() =>
    Math.min(100, Math.round((hoursToday() / Math.max(1, dailyGoalHours())) * 100)),
  )
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

  return (
    <div
      class="hidden lg:flex shrink-0 items-center gap-3.5 mx-2.5 mb-2.5 mt-2 h-11 rounded-full bg-white/[0.045] ring-1 ring-white/[0.07] pl-4 pr-1.5 select-none"
      role="status"
      aria-label={
        `Study status — ${today}. Level ${levelInfo().level} ${levelInfo().rankTitle}, ${streak()}-day streak, ` +
        `${hoursToday()} of ${dailyGoalHours()} hours today, ${daysLeft()} days to ${countdownLabel()}.` +
        (focusRunning() ? ` Focus timer running, ${focusClock()} remaining.` : '')
      }
    >
      {/* Rank + Date + Offline Notice */}
      <span class="flex items-center gap-2.5 shrink-0 text-[12px] text-white/55">
        <span class="flex items-center gap-1.5 font-semibold tracking-tight text-white/90">
          <Trophy class="size-3 text-primary" aria-hidden="true" />
          <span class="tabular-nums">Lv. {levelInfo().level}</span>
          <span class="text-white/50 font-normal">· {levelInfo().rankTitle}</span>
        </span>
        <span aria-hidden="true" class="h-3 w-px bg-white/15"></span>
        <span class="tabular-nums text-white/50">{today}</span>
        <Show when={!online()}>
          <span aria-hidden="true" class="h-3 w-px bg-white/15"></span>
          <span
            class="flex items-center gap-1 text-white/80"
            title="Offline — showing cached content"
          >
            <WifiOff class="size-3" aria-hidden="true" />
            <span class="text-[11px]">offline</span>
          </span>
        </Show>
      </span>

      {/* 32-day study consistency dot strip */}
      <div
        class="flex-1 flex items-center justify-center gap-[5px] min-w-0 overflow-hidden"
        title="Last 32 days of study"
        aria-hidden="true"
      >
        <For each={dots()}>
          {(c, i) => (
            <span
              class={cn(
                'size-1.5 rounded-full shrink-0 transition-colors',
                dotClass(c.minutes, i() === dots().length - 1 && cells().length > 0),
              )}
            ></span>
          )}
        </For>
      </div>

      {/* Live focus session shortcut (appears while focus timer runs) */}
      <Show when={focusRunning()}>
        <a
          href={resolve(pathForTab('focus'))}
          class="flex items-center gap-1.5 shrink-0 rounded-full bg-white/12 ring-1 ring-white/20 px-2.5 py-1 text-[11px] text-white tabular-nums hover:bg-white/20 transition-colors"
          title="Focus session in progress — click to open Focus Studio"
        >
          <Timer class="size-3 text-primary" aria-hidden="true" />
          {focusClock()}
        </a>
      </Show>

      {/* Streak + multiplier */}
      <span class="flex items-center gap-1.5 shrink-0 text-[12px] text-white/55" title="Current study streak">
        <Flame class="size-3.5 text-primary" aria-hidden="true" />
        <span class="font-semibold text-white tabular-nums">{streak()}d streak</span>
        <Show when={levelInfo().streakMultiplier > 1}>
          <span class="text-[11.5px] text-white/75 tabular-nums">
            · {levelInfo().streakMultiplier}x
          </span>
        </Show>
      </span>

      {/* Daily energy goal progress */}
      <span class="flex items-center gap-2 shrink-0 text-[12px] text-white/45" title="Today's study goal">
        <span class="tabular-nums">
          <span class="text-white/85 font-medium">{hoursToday().toFixed(1)}</span> / {dailyGoalHours()}h
        </span>
        <span aria-hidden="true" class="h-1 w-14 rounded-full bg-white/10 overflow-hidden">
          <span
            class="block h-full rounded-full transition-[width] duration-500"
            style={`width: ${goalPct()}%; background: var(--tint-signal)`}
          ></span>
        </span>
      </span>

      {/* Exam milestone countdown */}
      <span class="shrink-0 pr-2 text-[12px] font-medium text-white/85 tabular-nums">
        {daysLeft()}d · {countdownLabel()}
      </span>
    </div>
  )
}
