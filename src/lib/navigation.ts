// Navigation bridge — the port of `$app/navigation`'s `goto()` and
// `$app/paths`' `resolve()` for module-scope callers (the zustand store and
// services can't use router hooks).
//
// AppLayout registers the real navigator once (useNavigate from
// @solidjs/router); every `goto(path)` call site keeps its original name and
// semantics. `resolve()` is an identity: paths are plain strings here.

type NavigateFn = (path: string) => void

let navigateFn: NavigateFn | null = null

/** Called once by the root layout to wire the router's navigate. */
export function setNavigator(fn: NavigateFn): void {
  navigateFn = fn
}

/** Original `$app/navigation` goto(path) — SPA navigation. */
export function goto(path: string, base = import.meta.env?.BASE_URL ?? '/'): void {
  const resolvedPath = resolve(path, base)
  if (navigateFn === null) {
    // No router wired (e.g. very early boot) — hard navigate as a fallback.
    if (typeof window !== 'undefined') window.location.assign(resolvedPath)
    return
  }
  navigateFn(resolvedPath)
}

/** Resolve a route-rooted path under Vite's deployment base. */
export function resolve(path: string, base = import.meta.env?.BASE_URL ?? '/'): string {
  const basePath = base.replace(/\/+$/, '')
  if (!basePath || !path.startsWith('/') || path === basePath || path.startsWith(`${basePath}/`)) {
    return path
  }
  return `${basePath}${path}`
}
