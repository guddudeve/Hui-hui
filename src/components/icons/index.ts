import type { JSX } from '@solidjs/web'
import type { LucideIconProps } from './lucide'
import {
  BookOpen,
  CircleAlert,
  CircleHelp,
  ClipboardCheck,
  FlaskConical,
  Gauge,
  House,
  Library,
  ListChecks,
  NotebookPen,
  Settings,
  SunMoon,
  Target,
  User,
} from './lucide'

/**
 * Icon registry — the single place where Lucide icons are bound to keys.
 * Route metadata and navigation reference icons by KEY (see types/navigation),
 * so swapping an icon is a one-line change here.
 */

export interface IconProps {
  size?: number | string
  class?: string
  'aria-hidden'?: boolean | 'true' | 'false'
}

export type IconComponent = (props: LucideIconProps) => JSX.Element

export const NAV_ICONS = {
  dashboard: House,
  focus: Target,
  tests: ClipboardCheck,
  doubts: CircleHelp,
  analytics: Gauge,
  learning: BookOpen,
  library: Library,
  notes: NotebookPen,
  syllabus: ListChecks,
  playground: FlaskConical,
  profile: User,
  settings: Settings,
  notFound: CircleAlert,
} as const satisfies Record<string, IconComponent>

export type NavIconKey = keyof typeof NAV_ICONS

/** Icons for platform-level actions (not tied to a route). */
export const ACTION_ICONS = {
  theme: SunMoon,
} as const satisfies Record<string, IconComponent>

export function iconFor(key: NavIconKey): IconComponent {
  return NAV_ICONS[key]
}

// Re-export the full vendored Lucide set — ported components import icons by
// their original lucide-svelte names from here ('@/components/icons').
export * from './lucide'
