// ============================================================================
// HTML SANITIZER — allowlist-based, dependency-free (master-spec §6/§19).
// ----------------------------------------------------------------------------
// HTML widget packages ship markup as DATA. Before any of it reaches the DOM
// it passes through this allowlist pass: every element and attribute not
// explicitly permitted is removed (or unwrapped for neutral containers), and
// URL-bearing attributes are scheme-checked. The result is guaranteed inert —
// no script execution vectors, no CSS-position escapes, no event handlers.
//
// Design notes:
//   - DOMParser-based (browser API; happy-dom provides it for unit tests).
//     The function itself is pure string→string, so callers decide WHERE it
//     runs — SSR modules must keep it client-side (WidgetHtml does).
//   - Neutral containers (div/span/p/…) are UNWRAPPED so formatting inside a
//     disallowed wrapper survives; hostile elements (script/style/iframe/…)
//     are dropped WITH their content.
//   - `class` is allowed: widget styles are namespaced under .dhw-<id> by the
//     css-scope pass, so a template class cannot restyle the host app.
//   - `style` attributes are stripped entirely — inline CSS is an overlay
//     vector (position:fixed, z-index…) and the CSS pipeline is the only
//     sanctioned styling route for templates.
//   - Links are forced to target=_blank + rel=noopener noreferrer.
// ============================================================================

/** Elements allowed through, with their allowed attributes. */
const ALLOWED: Record<string, Set<string>> = {
  a: new Set(['href', 'title']),
  abbr: new Set(['title']),
  b: new Set(),
  blockquote: new Set(['cite']),
  br: new Set(),
  code: new Set(),
  dd: new Set(),
  del: new Set(),
  div: new Set(),
  dl: new Set(),
  dt: new Set(),
  em: new Set(),
  figcaption: new Set(),
  figure: new Set(),
  h1: new Set(),
  h2: new Set(),
  h3: new Set(),
  h4: new Set(),
  h5: new Set(),
  h6: new Set(),
  hr: new Set(),
  i: new Set(),
  img: new Set(['src', 'alt', 'width', 'height']),
  ins: new Set(),
  kbd: new Set(),
  li: new Set(),
  mark: new Set(),
  ol: new Set(),
  p: new Set(),
  pre: new Set(),
  q: new Set(['cite']),
  s: new Set(),
  small: new Set(),
  span: new Set(),
  strong: new Set(),
  sub: new Set(),
  sup: new Set(),
  table: new Set(),
  tbody: new Set(),
  td: new Set(['colspan', 'rowspan']),
  tfoot: new Set(),
  th: new Set(['colspan', 'rowspan', 'scope']),
  thead: new Set(),
  tr: new Set(),
  u: new Set(),
  ul: new Set(),
}

/** Attributes allowed on every allowed element. */
const GLOBAL_ATTRS = new Set(['class', 'title'])

/** Hostile elements — removed together with their entire subtree. */
const DROP_WITH_CONTENT = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'noscript',
  'template',
  'svg',
  'math',
  'form',
  'input',
  'button',
  'select',
  'option',
  'textarea',
  'link',
  'meta',
  'base',
  'audio',
  'video',
  'source',
  'track',
  'canvas',
  'dialog',
  'slot',
  'frame',
  'frameset',
])

/** URL schemes accepted for navigation/image sources. */
function safeUrl(value: string, kind: 'nav' | 'image'): string | null {
  const v = value.trim()
  if (/^(https?:|mailto:)/i.test(v)) return v
  // Protocol-relative and same-document URLs are navigation-safe.
  if (kind === 'nav' && (v.startsWith('/') || v.startsWith('#'))) return v
  // Images: same-origin relative paths are fine.
  if (kind === 'image' && v.startsWith('/')) return v
  return null
}

function sanitizeNode(node: Element): void {
  // Live iteration: unwrap/remove shifts the child list, so we process by
  // index and only advance when the child at the index is kept. Newly exposed
  // children (from an unwrap) are visited on the next pass — a snapshot walk
  // would let hostile wrappers hide their content from the allowlist.
  let i = 0
  while (i < node.children.length) {
    // The loop bound above guarantees the child at `i` exists.
    const child = node.children[i]!
    const tag = child.tagName.toLowerCase()

    if (DROP_WITH_CONTENT.has(tag)) {
      child.remove()
      continue
    }
    if (!(tag in ALLOWED)) {
      // Neutral or unknown container → unwrap, keep the children flowing.
      const parent = child.parentNode
      while (child.firstChild) parent?.insertBefore(child.firstChild, child)
      child.remove()
      continue
    }

    // Attribute allowlist (+ URL scheme checks, + link hardening).
    for (const attr of Array.from(child.attributes)) {
      const name = attr.name.toLowerCase()
      const globalOk = GLOBAL_ATTRS.has(name)
      // The `tag in ALLOWED` guard above guarantees the entry exists.
      const localOk = ALLOWED[tag]!.has(name)
      if (!globalOk && !localOk) {
        child.removeAttribute(attr.name)
        continue
      }
      if (name === 'href') {
        const safe = safeUrl(attr.value, 'nav')
        if (safe === null) child.removeAttribute(attr.name)
        else attr.value = safe
      }
      if (name === 'src') {
        const safe = safeUrl(attr.value, 'image')
        if (safe === null) child.removeAttribute(attr.name)
        else attr.value = safe
      }
      if (name === 'width' || name === 'height') {
        if (!/^\d{1,4}$/.test(attr.value.trim())) child.removeAttribute(attr.name)
      }
      if ((name === 'colspan' || name === 'rowspan' || name === 'scope') && !/^[\w-]{1,12}$/.test(attr.value)) {
        child.removeAttribute(attr.name)
      }
    }
    if (tag === 'a' && child.hasAttribute('href')) {
      child.setAttribute('target', '_blank')
      child.setAttribute('rel', 'noopener noreferrer')
    }

    sanitizeNode(child)
    i++
  }
}

/**
 * Sanitize an HTML fragment against the platform allowlist.
 * Idempotent — running it on already-sanitized markup is a no-op.
 */
export function sanitizeHtml(input: string): string {
  const doc = new DOMParser().parseFromString(input, 'text/html')
  sanitizeNode(doc.body)
  return doc.body.innerHTML
}

/** Escape a plain string for safe interpolation into markup (data tokens). */
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
