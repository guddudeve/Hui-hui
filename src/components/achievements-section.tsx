// AchievementsSection — interactive badge gallery with category filter tabs,
// dual-coded unlocked/locked state, rarity metadata, and live progress tracking.
import { createMemo, createSignal, For, Show } from 'solid-js'
import type { Component } from 'solid-js'
import type { JSX } from '@solidjs/web'
import {
  Footprints, Flame, Zap, Shield, Target, Crown, Swords, Atom, FlaskConical,
  Sigma, Trophy, Moon, Sunrise, Medal, Sparkles, MessageCircleQuestion, Lock, Check,
  Flag, Timer, Archive, MonitorPlay, Hourglass,
} from '@/components/icons'
import type { LucideIconProps } from '@/components/icons'
import { GlassCard, ProgressRing } from '@/components/ui'
import { useLiveAchievements } from '@/components/use-achievements.solid'
import { cn } from '@/lib/utils'

type IconComponent = Component<LucideIconProps>

const ICONS: Record<string, IconComponent> = {
  Footprints, Flame, Zap, Shield, Target, Crown, Swords, Atom, FlaskConical,
  Sigma, Trophy, Moon, Sunrise, Medal, Sparkles, MessageCircleQuestion,
  Flag, Timer, Archive, MonitorPlay, Hourglass,
}

const RARITY: Record<string, { ring: string; bg: string; label: string }> = {
  Common: { ring: 'text-white/60', bg: 'bg-white/[0.06]', label: 'text-muted-foreground' },
  Rare: { ring: 'text-white/75', bg: 'bg-white/[0.1]', label: 'text-foreground/75' },
  Epic: { ring: 'text-white/90', bg: 'bg-white/[0.14]', label: 'text-foreground/90' },
  Legendary: { ring: 'text-primary', bg: 'bg-white/[0.2]', label: 'text-primary' },
}

const CATEGORIES = ['All', 'Study Streak', 'Test Mastery', 'Subject Expert', 'Special']

export default function AchievementsSection(): JSX.Element {
  const [cat, setCat] = createSignal('All')
  const live = useLiveAchievements()
  const filtered = createMemo(() =>
    cat() === 'All' ? live.list : live.list.filter((a) => a.category === cat()),
  )

  return (
    <section id="achievements" aria-label="Achievements" class="flex flex-col gap-4">
      <GlassCard class="p-4 sm:p-5">
        <div class="flex items-center justify-between flex-wrap gap-3">
          <div class="min-w-0">
            <h3 class="text-sm font-semibold flex items-center gap-2 text-foreground">
              <Trophy class="size-4 text-primary shrink-0" aria-hidden="true" />
              <span>Achievement Badges</span>
              <span class="font-normal text-muted-foreground">· Personal Milestone Archive</span>
            </h3>
            <p class="text-[12.5px] text-muted-foreground mt-1 tabular-nums">
              {live.earnedCount} of {live.list.length} unlocked · tracked live from your study activity
            </p>
          </div>
          <ProgressRing value={live.earnedCount / Math.max(1, live.list.length)} size={48} stroke={5} valueClass="text-primary">
            <span class="text-[12px] tabular-nums">{Math.round((live.earnedCount / Math.max(1, live.list.length)) * 100)}%</span>
          </ProgressRing>
        </div>
      </GlassCard>

      {/* Interactive Category Filter Segmented Bar */}
      <div class="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Filter achievement badges">
        <For each={CATEGORIES}>
          {(c) => {
            const active = () => cat() === c
            return (
              <button
                type="button"
                role="tab"
                aria-selected={active() ? 'true' : 'false'}
                onClick={() => setCat(c)}
                class={cn(
                  'rounded-lg px-3.5 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0',
                  active()
                    ? 'bg-cream text-cream-foreground elev-1'
                    : 'bg-white/[0.04] text-muted-foreground hover:bg-white/[0.09] hover:text-foreground',
                )}
              >
                {c}
              </button>
            )
          }}
        </For>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        <For each={filtered()}>
          {(a) => {
            const Icon = ICONS[a.icon] ?? Trophy
            const r = RARITY[a.rarity]!
            return (
              <GlassCard
                class={cn(
                  'p-4 flex flex-col gap-3 relative overflow-hidden card-hover',
                  !a.earned && 'opacity-85',
                  a.newlyUnlocked && 'ring-1 ring-white/40',
                )}
              >
                <div class="flex items-start justify-between gap-2">
                  <span class={cn('grid place-items-center size-11 rounded-xl relative shrink-0', a.earned ? r.bg : 'bg-white/[0.05]')}>
                    <Icon class={cn('size-5.5', a.earned ? r.ring : 'text-muted-foreground')} aria-hidden="true" />
                    <Show when={!a.earned}>
                      <span class="absolute -bottom-1 -right-1 grid place-items-center size-4.5 rounded-full bg-card border border-border">
                        <Lock class="size-2.5 text-muted-foreground" aria-hidden="true" />
                      </span>
                    </Show>
                    <Show when={a.earned}>
                      <span class="absolute -bottom-1 -right-1 grid place-items-center size-4.5 rounded-full bg-white text-black">
                        <Check class="size-2.5" aria-hidden="true" />
                      </span>
                    </Show>
                  </span>

                  <div class="text-right text-[12px] leading-tight">
                    <span class={cn('block font-medium', r.label)}>{a.rarity}</span>
                    <Show when={a.newlyUnlocked}>
                      <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-primary mt-0.5">
                        <Sparkles class="size-2.5" aria-hidden="true" /> New
                      </span>
                    </Show>
                  </div>
                </div>

                <div>
                  <p class="text-[14px] font-semibold text-foreground">{a.title}</p>
                  <p class="text-[12px] text-muted-foreground mt-0.5 leading-relaxed">{a.description}</p>
                </div>

                <Show
                  when={a.earned}
                  fallback={
                    <div class="mt-auto pt-1">
                      <div class="flex items-center justify-between text-[12px] text-muted-foreground mb-1.5">
                        <span>Progress</span>
                        <span class="tabular-nums">{Math.round(a.progress * 100)}%</span>
                      </div>
                      <span class="block h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                        <span class="block h-full rounded-full transition-all duration-700" style={`width: ${a.progress * 100}%; background: var(--tint-signal)`}></span>
                      </span>
                    </div>
                  }
                >
                  <p class="text-[12px] text-foreground/75 mt-auto pt-1 tabular-nums">
                    Unlocked {a.earnedAt}
                  </p>
                </Show>
              </GlassCard>
            )
          }}
        </For>
      </div>
    </section>
  )
}
