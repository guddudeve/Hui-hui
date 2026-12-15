// TopNav — primary game-aligned shell navigation. Every destination is a real
// <a href> (crawlable, middle-click safe, keyboard-first), while secondary
// workspaces (Analytics, Notes, Doubts, Playground, Profile) sit one click away
// inside the More menu so nothing is hidden and the bar never crowds.
import { createEffect, createMemo, createSignal, For, onSettled, Show, untrack } from 'solid-js'
import type { Component } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { pathForTab } from '@/lib/routes'
import { goto, resolve } from '@/lib/navigation'
import type { TabId } from '@/state/store'
import { Avatar, IconButton } from '@/components/ui'
import NotificationBell from './NotificationBell'
import { openPalette } from '@/state/palette-state.solid'
import { computePlayerLevel } from '@/domain/game-progression'
import { playActionTick } from '@/lib/sound'
import { cn } from '@/lib/utils'
import {
  Keyboard,
  Triangle,
  Search,
  House,
  GraduationCap,
  ClipboardList,
  NotebookPen,
  ChartLine,
  UserRound,
  ListChecks,
  MessagesSquare,
  FlaskConical,
  Timer,
  ChevronDown,
  Trophy,
  Volume2,
  VolumeX,
} from '@/components/icons'
import type { LucideIconProps } from '@/components/icons'

type IconComponent = Component<LucideIconProps>

const PRIMARY_TABS: { id: TabId; label: string }[] = [
  { id: 'home', label: 'Dashboard' },
  { id: 'learning', label: 'Learning' },
  { id: 'tests', label: 'Tests' },
  { id: 'syllabus', label: 'Syllabus' },
]

const MORE_ITEMS: { id: TabId; label: string; subtitle: string; shortcut?: string }[] = [
  { id: 'analytics', label: 'Analytics', subtitle: 'Progress curves & consistency', shortcut: '6' },
]

const TAB_META: Partial<Record<TabId, { label: string; icon: IconComponent }>> = {
  home: { label: 'Quest Hub', icon: House },
  learning: { label: 'Learning', icon: GraduationCap },
  tests: { label: 'Test Arena', icon: ClipboardList },
  notes: { label: 'Notes', icon: NotebookPen },
  focus: { label: 'Focus Studio', icon: Timer },
  analytics: { label: 'Analytics', icon: ChartLine },
  profile: { label: 'Profile', icon: UserRound },
  syllabus: { label: 'Syllabus Map', icon: ListChecks },
  doubts: { label: 'Doubt Forum', icon: MessagesSquare },
  playground: { label: 'Board Editor', icon: FlaskConical },
}

const SECONDARY_SET = new Set<TabId>(['analytics', 'notes', 'doubts', 'playground'])

export default function TopNav(): JSX.Element {
  const meta = createMemo(() => TAB_META[app.activeTab])
  const profileName = createMemo(() => app.profile.name)
  const onProfile = createMemo(() => app.activeTab === 'profile')
  const onSecondary = createMemo(() => SECONDARY_SET.has(app.activeTab))
  const levelInfo = createMemo(() => computePlayerLevel(app.points, app.streak))

  const [moreOpen, setMoreOpen] = createSignal(false)

  let navRef: HTMLDivElement | undefined
  const tabRefs: Partial<Record<TabId, HTMLAnchorElement | null>> = {}

  function centerNav(smooth: boolean) {
    const nav = navRef
    const el = untrack(() => tabRefs[app.activeTab])
    if (!nav || !el) return
    const elLeft =
      el.offsetParent === nav.offsetParent
        ? el.offsetLeft - nav.offsetLeft
        : el.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft
    const target = elLeft - nav.clientWidth / 2 + el.offsetWidth / 2
    nav.scrollTo({ left: Math.max(0, target), behavior: smooth ? 'smooth' : 'auto' })
  }

  createEffect(
    () => app.activeTab,
    () => {
      setMoreOpen(false)
      centerNav(true)
    },
  )

  function onResize() {
    centerNav(false)
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && moreOpen()) {
      setMoreOpen(false)
    }
  }

  onSettled(() => {
    window.addEventListener('resize', onResize)
    window.addEventListener('keydown', onKeydown)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKeydown)
    }
  })

  function openTrophyRoom() {
    playActionTick(app.soundEnabled)
    appStore.getState().setDashboardView('trophies')
    if (app.activeTab !== 'home') {
      appStore.getState().syncActiveTab('home')
      goto(resolve('/'))
    }
  }

  function toggleSound() {
    const next = !app.soundEnabled
    appStore.getState().setSoundEnabled(next)
    if (next) playActionTick(true)
  }

  return (
    <header class="relative z-40 shrink-0 lg:h-[72px] border-b border-white/[0.05] lg:border-b-0">
      <div class="relative flex flex-col lg:flex-row lg:items-center lg:h-full px-3 sm:px-4 gap-2 lg:gap-4 py-2 lg:py-0 min-w-0">
        {/* Top bar row (brand + desktop page identity + right utility controls) */}
        <div class="flex items-center justify-between lg:justify-start gap-3 min-w-0 lg:shrink-0">
          <a
            href={resolve(pathForTab('home'))}
            aria-label="Project Delta — go to dashboard"
            class="flex items-center gap-2.5 shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span class="grid place-items-center size-8 lg:size-10 rounded-xl lg:rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/20 transition-transform hover:scale-105 active:scale-95">
              <Triangle class="size-4 lg:size-[17px] fill-current" aria-hidden="true" />
            </span>
            <span class="font-semibold tracking-tight text-[15px] lg:hidden whitespace-nowrap">
              Project <span class="text-primary">Delta</span>
            </span>
          </a>

          {/* Desktop page title */}
          <h1 class="hidden lg:block text-[22px] xl:text-[25px] leading-none font-semibold tracking-tight truncate max-w-[190px]">
            {meta()?.label}
          </h1>

          {/* Tablet compact identity */}
          <div
            aria-hidden="true"
            class="hidden sm:flex lg:hidden items-center gap-2 overflow-hidden pointer-events-none shrink-0"
          >
            <span class="h-4 w-px bg-border shrink-0"></span>
            <Show when={meta()?.icon} keyed>
              {(Icon) => <Icon class="size-3.5 text-primary shrink-0" />}
            </Show>
            <span class="text-[13px] font-medium whitespace-nowrap">{meta()?.label}</span>
          </div>

          {/* Mobile right utilities (shown < lg on row 1) */}
          <div class="flex lg:hidden items-center gap-1.5 shrink-0 ml-auto">
            <IconButton
              label={app.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              onclick={toggleSound}
            >
              <Show when={app.soundEnabled} fallback={<VolumeX class="size-4" />}>
                <Volume2 class="size-4" />
              </Show>
            </IconButton>
            <IconButton label="Search Project Delta (Ctrl+K)" onclick={() => openPalette('topbar')}>
              <Search class="size-4" />
            </IconButton>
            <NotificationBell />
            <a
              href={resolve(pathForTab('profile'))}
              aria-label="Your profile and settings"
              aria-current={onProfile() ? 'page' : undefined}
              title="Your profile & settings"
              class={cn(
                'rounded-full transition-all shrink-0',
                onProfile()
                  ? 'ring-2 ring-primary ring-offset-2 ring-offset-background'
                  : 'opacity-90 hover:opacity-100 hover:ring-1 hover:ring-white/25',
              )}
            >
              <Avatar name={profileName()} size={32} />
            </a>
          </div>
        </div>

        {/* Navigation row: centered/right on desktop, clean full-width row on phones/tablets */}
        <nav
          class="flex-1 flex items-center justify-between lg:justify-end gap-1.5 min-w-0"
          aria-label="Primary"
        >
          <div
            ref={(el) => (navRef = el)}
            class="flex items-center gap-1 lg:gap-1.5 rounded-full lg:rounded-none bg-white/[0.04] lg:bg-transparent border border-white/[0.08] lg:border-0 p-1 lg:p-0 overflow-x-auto scroll-none min-w-0"
          >
            <For each={PRIMARY_TABS}>
              {(t) => {
                const Icon = TAB_META[t.id]?.icon
                const active = () => app.activeTab === t.id
                return (
                  <a
                    href={resolve(pathForTab(t.id))}
                    ref={(el) => (tabRefs[t.id] = el)}
                    aria-current={active() ? 'page' : undefined}
                    class={cn(
                      'flex items-center gap-1.5 rounded-full px-2.5 sm:px-3 lg:px-3.5 py-1.5 lg:py-2 text-[12px] sm:text-[12.5px] lg:text-[13px] font-medium transition-all whitespace-nowrap shrink-0',
                      active()
                        ? 'bg-cream text-cream-foreground elev-1'
                        : 'text-muted-foreground hover:text-foreground hover:bg-white/5 lg:text-white/60 lg:hover:text-white lg:hover:bg-white/10',
                    )}
                    style={
                      active()
                        ? 'background: var(--tint-signal); color: var(--tint-signal-foreground)'
                        : undefined
                    }
                  >
                    {Icon ? <Icon class="hidden lg:block size-3.5 shrink-0 opacity-85" aria-hidden="true" /> : null}
                    <span>{t.label}</span>
                  </a>
                )
              }}
            </For>
          </div>

          {/* More menu sits OUTSIDE overflow-x-auto so the popover never clips */}
          <div class="relative shrink-0">
            <button
              type="button"
              onClick={() => setMoreOpen(!moreOpen())}
              aria-expanded={moreOpen() ? 'true' : 'false'}
              aria-haspopup="menu"
              class={cn(
                'flex items-center gap-1 rounded-full px-2.5 sm:px-3 lg:px-3.5 py-1.5 lg:py-2 text-[12px] sm:text-[12.5px] lg:text-[13px] font-medium transition-all whitespace-nowrap shrink-0',
                onSecondary()
                  ? 'elev-1 font-semibold'
                  : moreOpen()
                    ? 'bg-white/15 text-white'
                    : 'bg-white/[0.04] lg:bg-transparent border border-white/[0.08] lg:border-0 text-white/65 hover:text-white hover:bg-white/10',
              )}
              style={
                onSecondary()
                  ? 'background: var(--tint-signal); color: var(--tint-signal-foreground)'
                  : undefined
              }
            >
              <span>{onSecondary() ? (meta()?.label ?? 'More') : 'More'}</span>
              <ChevronDown
                class={cn('size-3.5 shrink-0 transition-transform duration-200', moreOpen() && 'rotate-180')}
                aria-hidden="true"
              />
            </button>

            <Show when={moreOpen()}>
              <button
                type="button"
                class="fixed inset-0 z-[70] cursor-default"
                aria-label="Close navigation menu"
                onClick={() => setMoreOpen(false)}
              ></button>
              <div
                role="menu"
                aria-label="More study workspaces"
                class="absolute right-0 top-full z-[75] mt-2 w-[min(272px,86vw)] glass-strong rounded-2xl elev-3 ring-1 ring-white/15 p-1.5"
              >
                <For each={MORE_ITEMS}>
                  {(item) => {
                    const Icon = TAB_META[item.id]?.icon
                    const isCurrent = () => app.activeTab === item.id
                    return (
                      <a
                        role="menuitem"
                        href={resolve(pathForTab(item.id))}
                        onClick={() => setMoreOpen(false)}
                        class={cn(
                          'flex items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                          isCurrent()
                            ? 'bg-white/15 text-white'
                            : 'text-foreground/85 hover:bg-white/[0.08] hover:text-white',
                        )}
                      >
                        <span class="grid place-items-center size-8 rounded-lg bg-white/[0.07] text-primary shrink-0">
                          {Icon ? <Icon class="size-4" aria-hidden="true" /> : null}
                        </span>
                        <span class="min-w-0 flex-1">
                          <span class="block text-[13px] font-medium truncate">{item.label}</span>
                          <span class="block text-[11px] text-muted-foreground truncate">{item.subtitle}</span>
                        </span>
                        <Show when={item.shortcut}>
                          <kbd class="shrink-0 rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[11px] text-white/60">
                            {item.shortcut}
                          </kbd>
                        </Show>
                      </a>
                    )
                  }}
                </For>
              </div>
            </Show>
          </div>
        </nav>

        {/* Desktop right utility cluster (Level/XP HUD + sound + search + notifications + shortcuts + avatar) */}
        <div class="hidden lg:flex items-center gap-1.5 shrink-0">
          <span aria-hidden="true" class="h-6 w-px bg-white/10 mr-0.5"></span>

          <button
            type="button"
            onClick={openTrophyRoom}
            title={`${levelInfo().rankTitle} · ${levelInfo().xpIntoLevel}/${levelInfo().xpForNextLevel} XP to next level`}
            aria-label={`Level ${levelInfo().level} ${levelInfo().rankTitle}, ${levelInfo().totalXp.toLocaleString()} XP — open Trophy Room`}
            class="hidden xl:flex items-center gap-2 rounded-full bg-white/[0.06] ring-1 ring-white/10 px-3 py-1.5 text-[12px] font-medium text-white/90 hover:bg-white/12 transition-colors whitespace-nowrap shrink-0"
          >
            <Trophy class="size-3.5 text-primary shrink-0" aria-hidden="true" />
            <span class="tabular-nums font-semibold">Lv. {levelInfo().level}</span>
            <span class="text-white/35">·</span>
            <span class="tabular-nums text-white/75">{levelInfo().totalXp.toLocaleString()} XP</span>
          </button>

          <IconButton
            label={app.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            onclick={toggleSound}
          >
            <Show when={app.soundEnabled} fallback={<VolumeX class="size-4" />}>
              <Volume2 class="size-4" />
            </Show>
          </IconButton>

          <IconButton label="Search Project Delta (Ctrl+K)" onclick={() => openPalette('topbar')}>
            <Search class="size-4" />
          </IconButton>

          <NotificationBell />

          <IconButton label="Keyboard shortcuts" onclick={() => appStore.getState().setShortcuts(true)}>
            <Keyboard class="size-4" />
          </IconButton>

          <a
            href={resolve(pathForTab('profile'))}
            aria-label="Your profile and settings"
            aria-current={onProfile() ? 'page' : undefined}
            title="Your profile & settings"
            class={cn(
              'rounded-full transition-all shrink-0 ml-0.5',
              onProfile()
                ? 'ring-2 ring-primary ring-offset-2 ring-offset-background'
                : 'opacity-90 hover:opacity-100 hover:ring-1 hover:ring-white/25',
            )}
          >
            <Avatar name={profileName()} size={36} />
          </a>
        </div>
      </div>
    </header>
  )
}
