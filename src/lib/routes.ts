// The single source of truth for tab ↔ route mapping.
// Each tab is a route, and `activeTab` in the store is a MIRROR of the current
// URL (kept in sync by src/app/Layout.tsx) so legacy readers (widgets,
// notifications, shortcuts) keep working unchanged.

export type TabId =
  | 'home'
  | 'learning'
  | 'tests'
  | 'notes'
  | 'focus'
  | 'analytics'
  | 'profile'
  | 'syllabus'
  | 'doubts'
  | 'playground'

// Tab → pathname. Home is the site root; every other tab owns a top-level segment.
export const TAB_ROUTES: Record<TabId, string> = {
  home: '/',
  learning: '/learning',
  tests: '/tests',
  notes: '/notes',
  focus: '/focus',
  analytics: '/analytics',
  profile: '/profile',
  syllabus: '/syllabus',
  doubts: '/doubts',
  playground: '/playground',
}

// The six top-nav tabs (number keys 1–6, ArrowLeft/Right cycling).
// Profile is the account destination (avatar / P) and stays out of the loop.
export const NAV_TABS: TabId[] = ['home', 'learning', 'tests', 'notes', 'focus', 'analytics']

// Remove the deployment prefix before matching app routes.
export function routePathFromPathname(pathname: string, base = import.meta.env?.BASE_URL ?? '/'): string {
  const basePath = base.replace(/\/+$/, '')
  if (!basePath) return pathname
  if (pathname === basePath) return '/'
  return pathname.startsWith(`${basePath}/`) ? pathname.slice(basePath.length) : pathname
}

// pathname → TabId (null for unknown routes; trailing slashes tolerated).
// /library is kept as a legacy alias for the merged /learning page.
export function tabFromPath(pathname: string, base = import.meta.env?.BASE_URL ?? '/'): TabId | null {
  pathname = routePathFromPathname(pathname, base)
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (clean === '/library' || clean === '/notes' || clean === '/doubts') return 'learning'
  if (clean === '/analytics' || clean === '/focus') return 'home'
  if (clean === '/playground') return 'profile'
  for (const tab of Object.keys(TAB_ROUTES) as TabId[]) {
    if (TAB_ROUTES[tab] === clean) return tab
  }
  return null
}

// Tab → pathname (thin helper so call sites never hardcode the mapping).
// The return type is the literal route union (not `string`).
export type TabRoute = '/' | `/${Exclude<TabId, 'home'>}`
export function pathForTab(tab: TabId): TabRoute {
  return tab === 'home' ? '/' : `/${tab}`
}
