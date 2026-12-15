// ============================================================================
// ROOT LAYOUT — chrome + all GLOBAL app behavior. Solid Router 2.0 root
// render prop (see App.tsx).
// ============================================================================
// The chrome is REAL: the fixed viewport frame, TopNav, the desktop status
// strip, and the scroll-to-top affordance. Pages are real routes (/, /library,
// /tests, …) — see src/lib/routes.ts for the tab ↔ route mapping.
//
// GLOBAL BEHAVIORS OWNED BY THIS FILE
// 1. URL → activeTab mirror (browser back/forward, manual URL edits)
// 2. Time-of-day study signals (recordActivity — Night Owl / Early Bird)
// 3. Day rollover (rollDay on mount + every 30 s while open past midnight)
// 4. Content hydration from the generated catalog payload (localContentPayload
//    — synchronous, works online or offline; zustand persist caches it)
// 5. Daily auto backup (runAutoCloudSave on a 30 s poll; no-op unless enabled)
// 6. Interface density class on <html> (.density-compact ⇒ root font-size)
// 7. Service-worker registration + online/offline connection toasts
// 8. Global keyboard shortcuts (1–5 tabs, P profile, N notifications,
//    ? cheat sheet, ←/→ cycle, Esc close) — app.setTab() now navigates via goto()
// 9. Toaster mount (dark monochrome theme)
// 10. The single scroll hub (capture listener on the frame's <main>): publishes
//     pageScrolled (>48px — sticky chrome subscribes) and drives ScrollToTop
//     (>420px). One listener, one truth, every header bends together.
// ============================================================================
import { Errored, Show, createEffect, createSignal, onSettled } from 'solid-js'
import { useLocation, useNavigate } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { Toaster, toast } from '@/lib/toast'
import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import { runAutoCloudSave } from '@/data/backup/cloud-snapshot'
import { localContentPayload } from '@/data/content/local-content'
import { setNavigator } from '@/lib/navigation'
import { routePathFromPathname, tabFromPath } from '@/lib/routes'
import { setPageScrolled } from '@/state/page-scrolled.solid'

// --- chrome ---
import { DesktopSideRail, MobileBottomNav, MobileTopBar } from '@/components/layout/SideRail'
import WorkspaceHeader from '@/components/layout/WorkspaceHeader'
import Onboarding from '@/components/layout/Onboarding'
import InstallBanner from '@/components/layout/InstallBanner'
import Pwa from '@/components/layout/Pwa'
import ShortcutsOverlay from '@/components/layout/ShortcutsOverlay'
import VideoLayer from '@/components/layout/VideoLayer'
import ScrollToTop from '@/components/layout/ScrollToTop'
import CommandPalette from '@/components/layout/CommandPalette'
import { palette, closePalette, togglePalette } from '@/state/palette-state.solid'
import { bootRuntime } from '@/platform/runtime'
import { Key } from '@/lib/solid/key'

export default function Layout(props: { children?: JSX.Element }): JSX.Element {
  const location = useLocation()
  const navigate = useNavigate()

  // Module-scope `goto()` callers (the zustand store, services) navigate
  // through this bridge — the original used $app/navigation's goto directly.
  onSettled(() => {
    setNavigator(navigate)
  })

  // --- 1. URL → activeTab mirror -------------------------------------------
  // The URL is the source of truth. Every navigation (goto, back/forward,
  // manual edit) lands here; the store mirror keeps legacy readers in sync.
  createEffect(
    () => location.pathname,
    (pathname) => {
      const routePath = routePathFromPathname(pathname)
      const tab = tabFromPath(routePath)
      if (tab && tab !== appStore.getState().activeTab) {
        appStore.getState().syncActiveTab(tab)
      }
      if (routePath === '/notes') {
        appStore.getState().setLibraryView('notes')
      } else if (routePath === '/doubts') {
        appStore.getState().setLibraryView('doubts')
      } else if (routePath === '/analytics') {
        appStore.getState().setDashboardView('analytics')
      } else if (routePath === '/focus') {
        appStore.getState().setDashboardView('focus')
      }
    },
  )

  // --- 2. Time-of-day study signals -----------------------------------------
  // Night Owl / Early Bird achievements. Runs on boot; the store de-dupes to
  // once per calendar day.
  onSettled(() => {
    appStore.getState().recordActivity()
  })

  // --- 3. Day rollover --------------------------------------------------------
  // While the app stays open past midnight, reset today's counters and keep
  // the streak honest. Checked on mount + every 30 s.
  onSettled(() => {
    appStore.getState().rollDay()
    const iv = setInterval(() => appStore.getState().rollDay(), 30_000)
    return () => clearInterval(iv)
  })

  // --- 4. Content hydration ---------------------------------------------------
  // FRONTEND-ONLY: the catalog is generated deterministically in the browser
  // and hydrated synchronously — online or offline, first paint has full
  // content.
  onSettled(() => {
    appStore.getState().hydrateContent(localContentPayload())
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('onboarding')) {
      appStore.setState({ onboardingDone: false })
    }
  })

  // --- 4a. Global Focus Timer driver -----------------------------------------
  // Single authoritative 1s interval across the entire app so the timer ticks
  // in Quest Hub, Bento Widget, Focus Studio, and BottomStrip without double-ticking.
  createEffect(
    () => app.focusRunning,
    (running) => {
      if (!running) return
      const iv = setInterval(() => appStore.getState().tickFocus(), 1000)
      return () => clearInterval(iv)
    },
  )

  // --- 5. Daily auto backup -----------------------------------------------------
  // The reserved "auto" slot refreshes once per calendar day while the app is
  // open (localStorage-backed — see local-cloud.ts). runAutoCloudSave() is a
  // no-op when disabled or already saved today, so a 30 s poll stays cheap.
  onSettled(() => {
    runAutoCloudSave()
    const iv = setInterval(() => runAutoCloudSave(), 30_000)
    return () => clearInterval(iv)
  })

  // --- 6. Interface density ----------------------------------------------------
  // Compact scales the document ROOT font-size so every rem-based utility
  // tightens together. Must live on <html>.
  createEffect(
    () => app.density,
    (density) => {
      document.documentElement.classList.toggle('density-compact', density === 'compact')
    },
  )

  // --- 6a. UI scale -------------------------------------------------------------
  // The saved percentage (1–100) becomes --ui-scale; app.css applies it as
  // zoom on <html> so every unit scales together.
  createEffect(
    () => app.uiScale,
    (scale) => {
      document.documentElement.style.setProperty('--ui-scale', String(scale / 100))
    },
  )

  // --- 6b. Accent tint + reduce-motion contract --------------------------------
  // data-tint switches the four --tint-* CSS variables (app.css presets);
  // "mono" keeps the historical white. The motion classes form the OS
  // contract: motion-reduced = user asked for damping, motion-opt-out =
  // user explicitly kept motion even if the OS prefers reduced.
  createEffect(
    () => app.accent,
    (accent) => {
      document.documentElement.dataset.tint = accent
    },
  )
  createEffect(
    () => app.reduceMotion,
    (reduceMotion) => {
      const el = document.documentElement
      el.classList.toggle('motion-reduced', reduceMotion)
      el.classList.toggle('motion-opt-out', !reduceMotion)
    },
  )

  // --- 7. Service-worker registration + connection toasts ---------------------
  // (moved out of the old pwa.svelte — the visual offline pill is Pwa.svelte)
  onSettled(() => {
    if (!('serviceWorker' in navigator)) return
    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }
    if (document.readyState === 'complete') {
      register()
      return
    }
    window.addEventListener('load', register, { once: true })
    return () => window.removeEventListener('load', register)
  })
  onSettled(() => {
    const onOnline = () => toast('Back online', { description: 'Live data restored.' })
    const onOffline = () => toast('You are offline', { description: 'Showing cached content.' })
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  })

  // --- 8. Global keyboard shortcuts -------------------------------------------
  // Number-key tab jumps: 1..6 for the six top-nav tabs. The profile page
  // (merged profile + settings) is an account destination behind the avatar —
  // it gets its own P shortcut. Ctrl/Cmd+K opens the command palette.
  // Handlers call app.setTab(), which navigates.
  const NUM_KEYS = ['home', 'learning', 'tests', 'notes', 'focus', 'analytics'] as const

  function onKeydown(e: KeyboardEvent) {
    const s = appStore.getState()
    // Command palette first — works even while modifiers are held and
    // regardless of what has focus.
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      togglePalette('shortcut')
      return
    }
    if (e.key === 'Escape') {
      if (palette.open) {
        closePalette()
        return
      }
      if (s.shortcutsOpen) s.setShortcuts(false)
      return
    }
    const el = document.activeElement
    const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable)
    if (typing || s.theaterVideoId) return
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === '?') {
      s.setShortcuts(!s.shortcutsOpen)
      return
    }
    // navigation keys are swallowed while the cheat sheet is open
    if (s.shortcutsOpen) return
    // an in-progress test attempt must never be destroyed by a
    // stray number/arrow/P/N press (? and Escape above still work)
    if (s.attemptActive) return
    if (e.key.toLowerCase() === 'n') {
      s.setNotifOpen(!s.notifOpen)
      return
    }
    // P — the account page (merged profile + settings), same as the avatar.
    if (e.key.toLowerCase() === 'p') {
      if (s.activeTab !== 'profile') s.setTab('profile')
      return
    }
    if (e.key === 'ArrowRight') s.cycleTab(1)
    if (e.key === 'ArrowLeft') s.cycleTab(-1)
    const n = Number(e.key)
    if (!Number.isNaN(n) && e.key !== ' ' && n >= 1 && n <= NUM_KEYS.length) {
      const target = NUM_KEYS[n - 1]
      if (target && target !== s.activeTab) s.setTab(target)
    }
  }

  onSettled(() => {
    window.addEventListener('keydown', onKeydown)
    return () => window.removeEventListener('keydown', onKeydown)
  })

  // --- 10. The scroll hub --------------------------------------------------------
  // The frame's <main> is the app scroller (the document itself never scrolls).
  // One capture-phase listener publishes both scroll thresholds; capture is
  // required because most pages scroll in DESCENDANT containers and scroll
  // events don't bubble (but do propagate down through capture). The effect
  // re-runs per route: the keyed <main> is a fresh DOM node every navigation,
  // which also resets scroll to top for free.
  const [mainRef, setMainRef] = createSignal<HTMLElement>()
  const [showTop, setShowTop] = createSignal(false)
  let scrollTarget: HTMLElement | null = null

  createEffect(
    () => ({ route: location.pathname, el: mainRef() }),
    ({ el }) => {
      scrollTarget = null
      setShowTop(false)
      setPageScrolled(false)
      if (!el) return
      const onScroll = (e: Event) => {
        const t = e.target
        if (!(t instanceof HTMLElement)) return
        setPageScrolled(t.scrollTop > 48)
        if (t.scrollTop > 420) {
          scrollTarget = t
          setShowTop(true)
        } else if (t === scrollTarget) {
          scrollTarget = null
          setShowTop(false)
        }
      }
      el.addEventListener('scroll', onScroll, { capture: true, passive: true })
      return () => el.removeEventListener('scroll', onScroll, { capture: true })
    },
  )

  function scrollToTop() {
    const target = scrollTarget ?? mainRef()
    target?.scrollTo({ top: 0, behavior: 'smooth' })
    setShowTop(false)
  }

  // Full-bleed tabs manage their own padding (dashboards, pane layouts,
  // canvases). Every other content page gets a consistent reading gutter
  // from <main>.
  const FULL_BLEED = ['home', 'notes', 'playground', 'learning']

  // Platform runtime boot — one-shot init log (registries load lazily at
  // import time; this marker makes boot order visible in diagnostics).
  onSettled(() => {
    bootRuntime()
  })

  return (
    <>
      {/* Skip link — the first tab stop (a11y): jumps keyboard users past the
          navigation chrome straight into <main id="main">, which receives focus. */}
      <a class="skip-link" href="#main">
        Skip to main content
      </a>

      {/* App ground + shell: the ambient glow + grain paint behind a floating
          desktop frame (hairline gap from the viewport edges) that collapses to
          the classic full-bleed column on phones. Motion damping classes live on
          <html> (see effect 6b) so they also cover overlays outside the shell. */}
      <div
        class="ambient grain flex flex-col"
        // Inline positioning guarantees the shell always fills the viewport,
        // independent of stylesheet cascade order.
        style="position: fixed; inset: 0"
      >
        <div class="relative flex flex-col h-full lg:p-2">
          <div class="desktop-frame flex flex-col flex-1 min-h-0 lg:rounded-[22px] lg:overflow-hidden">
            <WorkspaceHeader />
            <MobileTopBar />
            <div class="flex-1 min-h-0 flex flex-col lg:flex-row">
              <DesktopSideRail />
              <div class="flex-1 min-w-0 min-h-0 flex flex-col lg:mb-1.5 lg:mr-1.5 lg:rounded-[18px] lg:overflow-hidden lg:bg-[oklch(0.138_0.008_265)] lg:ring-1 lg:ring-white/[0.07]">
                {/* Keyed by pathname: each navigation remounts the page fresh
                    (scroll resets, enter animation replays). */}
                <Key value={location.pathname}>
                  {() => (
                    <main
                      ref={(el) => setMainRef(el)}
                      id="main"
                      tabindex="-1"
                      class={
                        'flex-1 min-h-0 overflow-y-auto overflow-x-hidden scroll-thin snap-y-section animate-[fadeUp_0.25s_ease] outline-none ' +
                        (FULL_BLEED.includes(tabFromPath(location.pathname) ?? 'home') ? '' : 'px-6 pt-5 pb-8')
                      }
                    >
                      <Errored
                        fallback={(err): JSX.Element => (
                          <div class="p-6">
                            <p class="text-sm font-semibold mb-2">Page render error</p>
                            <pre class="text-xs whitespace-pre-wrap text-muted-foreground max-h-96 overflow-auto">{String(err())}</pre>
                          </div>
                        )}
                      >
                        {props.children}
                      </Errored>
                    </main>
                  )}
                </Key>
              </div>
              <MobileBottomNav />
            </div>
          </div>
        </div>
      </div>

      {/* Overlays (each self-gating; ported in src/components/layout/) */}
      <Show when={!app.onboardingDone}>
        <Onboarding />
      </Show>
      <InstallBanner />
      <VideoLayer />
      <ShortcutsOverlay />
      <CommandPalette />
      <ScrollToTop show={showTop()} onclick={scrollToTop} />
      <Pwa />
      {/* PORT-NOTE: the original svelte-sonner Toaster also docked desktop
          toasts 80px above the frame edge via `offset`; the vendored Toaster
          renders the identical dark monochrome toast styling at the viewport
          default (24px). */}
      <Toaster position="bottom-right" />
    </>
  )
}
