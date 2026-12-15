// ============================================================================
// /learning — one integrated Learning page.
// ----------------------------------------------------------------------------
// The library browser (subjects → chapters → lectures, filters, global search,
// continue watching, live classroom) with the lecture player, prev/next
// navigation, bookmarks and per-lecture notes built into the same layout.
// Opening a lecture replaces the right pane with the lecture detail.
// The old /library route renders this same page.
// ============================================================================
import { Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import LibraryView from '@/features/library'
import { GlassCard } from '@/components/ui'
import { Puzzle } from '@/components/icons'
import { isEnabled } from '@/services/packages.service.solid'
import { appStore } from '@/state/store'
import { cn } from '@/lib/utils'

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40'

export default function LearningPage(): JSX.Element {
        function goToSettings() {
                appStore.getState().jumpToSettings()
                appStore.getState().setTab('profile')
        }

        return (
                <Show
                        when={isEnabled('delta.learning')}
                        fallback={
                                /* Package gate (Settings → Packages) — quiet, labeled, one click away. */
                                <div class="grid min-h-[60vh] place-items-center p-4 sm:p-5">
                                        <GlassCard class="flex w-full max-w-md flex-col items-center gap-3 p-8 text-center">
                                                <span class="grid size-12 place-items-center rounded-2xl bg-white/[0.05] text-muted-foreground ring-1 ring-white/[0.07]">
                                                        <Puzzle class="size-6" aria-hidden="true" />
                                                </span>
                                                <h2 class="text-lg font-light">Learning is disabled</h2>
                                                <p class="text-balance text-sm text-muted-foreground">
                                                        The delta.learning package is disabled — the library browser, live classroom, lecture player, bookmarks and per-lecture notes stay off until it is enabled again.
                                                </p>
                                                <button
                                                        type="button"
                                                        onClick={goToSettings}
                                                        class={cn('mt-1 rounded-full bg-cream text-cream-foreground px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90', focusRing)}
                                                >
                                                        Enable in Settings
                                                </button>
                                        </GlassCard>
                                </div>
                        }
                >
                        <div class="flex h-full min-h-0 flex-col p-4 pt-4 sm:p-5 sm:pt-5">
                                <h1 class="sr-only">Learning</h1>
                                <div class="min-h-0 flex-1">
                                        <LibraryView />
                                </div>
                        </div>
                </Show>
        )
}
