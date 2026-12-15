// SideRail — slim dark left vertical navigation rail (desktop) + compact
// mobile header and bottom navigation strip. Mirrors the rounded inset
// workspace shell pattern with stacked icon+label destinations, quick-create
// action trigger, flyout workspaces menu, and bottom utility controls.
import { createEffect, createMemo, createSignal, For, onSettled, Show } from 'solid-js'
import type { Component } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { appStore, type TabId } from '@/state/store'
import { pathForTab } from '@/lib/routes'
import { resolve } from '@/lib/navigation'
import { Avatar, IconButton } from '@/components/ui'
import NotificationBell from './NotificationBell'
import { openPalette } from '@/state/palette-state.solid'
import { playActionTick } from '@/lib/sound'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import {
  BookOpen,
  ClipboardList,
  GraduationCap,
  House,
  ListChecks,
  MessageCircle,
  Pencil,
  Search,
  Target,
  Timer,
  Triangle,
  X,
} from '@/components/icons'
import type { LucideIconProps } from '@/components/icons'

type IconComponent = Component<LucideIconProps>

export const RAIL_ITEMS: { id: TabId; label: string; icon: IconComponent }[] = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'learning', label: 'Learn', icon: GraduationCap },
  { id: 'tests', label: 'Tests', icon: ClipboardList },
  { id: 'syllabus', label: 'Syllabus', icon: ListChecks },
]

export const TAB_LABELS: Partial<Record<TabId, string>> = {
  home: 'Quest Hub',
  learning: 'Learning',
  tests: 'Test Arena',
  notes: 'Notes',
  focus: 'Focus Studio',
  analytics: 'Analytics',
  profile: 'Profile & Settings',
  syllabus: 'Syllabus Map',
  doubts: 'Doubt Forum',
  playground: 'Board Editor',
}

export function DesktopSideRail(): JSX.Element {
  const [quickOpen, setQuickOpen] = createSignal(false)

  const profileName = createMemo(() => app.profile.name)
  const onProfile = createMemo(() => app.activeTab === 'profile')

  createEffect(
    () => app.activeTab,
    () => {
      setQuickOpen(false)
    },
  )

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && quickOpen()) {
      setQuickOpen(false)
    }
  }

  onSettled(() => {
    window.addEventListener('keydown', onKeydown)
    return () => window.removeEventListener('keydown', onKeydown)
  })



  const QUICK_ACTIONS: { label: string; subtitle: string; icon: IconComponent; run: () => void }[] = [
    {
      label: 'New study note',
      subtitle: 'Draft a quick formula or concept',
      icon: Pencil,
      run: () => {
        const sub = appStore.getState().subjects[0]?.name ?? 'General'
        appStore.getState().addNote({ title: 'Untitled note', subject: sub, content: '', tags: [] })
        app.setTab('notes')
        toast('Note created — start writing')
      },
    },
    {
      label: 'Start focus sprint',
      subtitle: 'Launch a timed distraction-free session',
      icon: Timer,
      run: () => app.setTab('focus'),
    },
    {
      label: 'Take practice test',
      subtitle: 'Open the timed Test Arena',
      icon: Target,
      run: () => app.setTab('tests'),
    },
    {
      label: 'Ask a doubt',
      subtitle: 'Post a question to your forum',
      icon: MessageCircle,
      run: () => app.setTab('doubts'),
    },
    {
      label: 'Browse lectures',
      subtitle: 'Continue your course modules',
      icon: BookOpen,
      run: () => app.setTab('learning'),
    },
  ]

  return (
    <aside
      aria-label="Primary workspace navigation"
      class="hidden lg:flex flex-col items-center justify-between w-[76px] shrink-0 py-3 px-1.5 select-none relative z-40"
    >
      {/* Top Group: Brand + Quick Action + Stacked Nav Destinations */}
      <div class="flex flex-col items-center gap-3 w-full">
        {/* Brand Emblem */}
        <a
          href={resolve(pathForTab('home'))}
          aria-label="Project Delta — go to Quest Hub"
          title="Project Delta"
          class="grid place-items-center size-10 rounded-xl bg-white/[0.06] text-primary hover:bg-white/[0.11] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Triangle class="size-4.5 fill-current" aria-hidden="true" />
        </a>

        {/* Primary Quick-Create Circle Trigger */}
        <div class="relative">
          <button
            type="button"
            onClick={() => {
              playActionTick(app.soundEnabled)
              setQuickOpen(!quickOpen())
            }}
            aria-label={quickOpen() ? 'Close quick create menu' : 'Quick create study action'}
            aria-expanded={quickOpen() ? 'true' : 'false'}
            aria-haspopup="menu"
            title="Quick create"
            class="grid place-items-center size-10 rounded-full elev-1 transition-transform hover:scale-105 active:scale-95"
            style="background: var(--tint-signal); color: var(--tint-signal-foreground)"
          >
            <Show when={quickOpen()} fallback={<Pencil class="size-4" aria-hidden="true" />}>
              <X class="size-4" aria-hidden="true" />
            </Show>
          </button>

          <Show when={quickOpen()}>
            <button
              type="button"
              class="fixed inset-0 z-[70] cursor-default"
              aria-label="Close quick create menu"
              onClick={() => setQuickOpen(false)}
            ></button>
            <div
              role="menu"
              aria-label="Quick study actions"
              class="absolute left-[calc(100%+12px)] top-0 z-[75] w-64 glass-strong rounded-2xl elev-3 ring-1 ring-white/15 p-1.5"
            >
              <p class="px-3 pt-2 pb-1 text-[11.5px] font-medium text-muted-foreground">
                Quick Actions
              </p>
              <For each={QUICK_ACTIONS}>
                {(action) => (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      playActionTick(app.soundEnabled)
                      setQuickOpen(false)
                      action.run()
                    }}
                    class="w-full flex items-center gap-3 rounded-xl px-2.5 py-2 text-left text-foreground/90 hover:bg-white/[0.08] hover:text-white transition-colors"
                  >
                    <span class="grid place-items-center size-8 rounded-lg bg-white/[0.07] text-primary shrink-0">
                      <action.icon class="size-4" aria-hidden="true" />
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="block text-[12.5px] font-medium truncate">{action.label}</span>
                      <span class="block text-[11px] text-muted-foreground truncate">{action.subtitle}</span>
                    </span>
                  </button>
                )}
              </For>
            </div>
          </Show>
        </div>

        <span aria-hidden="true" class="w-8 h-px bg-white/[0.08] my-0.5"></span>

        {/* Stacked Icon + Label Navigation Items */}
        <nav aria-label="Primary" class="flex flex-col items-center gap-2 w-full">
          <For each={RAIL_ITEMS}>
            {(item) => {
              const active = () => app.activeTab === item.id
              return (
                <a
                  href={resolve(pathForTab(item.id))}
                  aria-current={active() ? 'page' : undefined}
                  class={cn(
                    'group flex flex-col items-center gap-1 w-full py-1 rounded-xl transition-colors outline-none',
                    active() ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span
                    class={cn(
                      'grid place-items-center size-10 rounded-xl transition-all',
                      active()
                        ? 'elev-1 font-semibold'
                        : 'bg-white/[0.04] group-hover:bg-white/[0.1]',
                    )}
                    style={
                      active()
                        ? 'background: var(--tint-signal); color: var(--tint-signal-foreground)'
                        : undefined
                    }
                  >
                    <item.icon class="size-4.5 shrink-0" aria-hidden="true" />
                  </span>
                  <span class="text-[11px] font-medium leading-none whitespace-nowrap">
                    {item.label}
                  </span>
                </a>
              )
            }}
          </For>
        </nav>
      </div>

      {/* Bottom Utility Cluster */}
      <div class="flex flex-col items-center gap-2 w-full pt-2">
        <span aria-hidden="true" class="w-8 h-px bg-white/[0.08] mb-0.5"></span>

        <NotificationBell placement="rail" />

        <a
          href={resolve(pathForTab('profile'))}
          aria-label="Your profile and settings"
          aria-current={onProfile() ? 'page' : undefined}
          title="Profile & Settings"
          class={cn(
            'rounded-full transition-all shrink-0 mt-1',
            onProfile()
              ? 'ring-2 ring-primary ring-offset-2 ring-offset-background'
              : 'opacity-90 hover:opacity-100 hover:ring-1 hover:ring-white/25',
          )}
        >
          <Avatar name={profileName()} size={34} />
        </a>
      </div>
    </aside>
  )
}

export function MobileTopBar(): JSX.Element {
  const profileName = createMemo(() => app.profile.name)
  const onProfile = createMemo(() => app.activeTab === 'profile')
  const pageTitle = createMemo(() => TAB_LABELS[app.activeTab] ?? 'Project Delta')

  return (
    <header class="lg:hidden shrink-0 h-13 px-3 border-b border-white/[0.06] flex items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 min-w-0">
        <a
          href={resolve(pathForTab('home'))}
          aria-label="Project Delta — go to Quest Hub"
          class="grid place-items-center size-8 rounded-lg bg-white/[0.08] text-primary shrink-0"
        >
          <Triangle class="size-4 fill-current" aria-hidden="true" />
        </a>
        <h1 class="font-heading text-[15px] font-semibold tracking-tight text-foreground truncate">
          {pageTitle()}
        </h1>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <IconButton label="Search Project Delta" class="size-8" onclick={() => openPalette('topbar')}>
          <Search class="size-3.5" />
        </IconButton>
        <NotificationBell compact />
        <a
          href={resolve(pathForTab('profile'))}
          aria-label="Your profile and settings"
          aria-current={onProfile() ? 'page' : undefined}
          class={cn(
            'rounded-full transition-all shrink-0',
            onProfile() && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
          )}
        >
          <Avatar name={profileName()} size={30} />
        </a>
      </div>
    </header>
  )
}

export function MobileBottomNav(): JSX.Element {
  return (
    <nav
      aria-label="Mobile navigation"
      class="lg:hidden shrink-0 border-t border-white/[0.07] bg-[oklch(0.13_0_0)] px-1.5 py-1 flex items-center justify-around gap-1"
    >
      <For each={RAIL_ITEMS}>
        {(item) => {
          const active = () => app.activeTab === item.id
          return (
            <a
              href={resolve(pathForTab(item.id))}
              aria-current={active() ? 'page' : undefined}
              class={cn(
                'flex-1 flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap',
                active() ? 'text-primary bg-white/[0.07]' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <item.icon class="size-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </a>
          )
        }}
      </For>
    </nav>
  )
}
