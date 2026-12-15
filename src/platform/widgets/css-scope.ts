// ============================================================================
// CSS SCOPER — namespace a widget stylesheet under its widget root class
// (master-spec §8: "widget CSS must be namespaced so packages cannot collide
// with the host design system or with each other").
// ----------------------------------------------------------------------------
// Widget packages ship raw CSS as data. Before injection this pass prefixes
// every selector with the widget's root class (`.dhw-<id>`), so a package
// stylesheet can only ever style its own container subtree:
//
//     .quote { font-size: 1.2rem }        →   .dhw-quote-card .quote { … }
//     @media (min-width: 640px) { … }     →   condition kept, body re-scoped
//     @keyframes fade { … }               →   left untouched (inner selectors
//                                             are keyframe stops, not DOM)
//
// `:root`, `html` and `body` are rewritten to the scope itself — a package
// may define its own local custom properties without leaking them globally.
//
// The implementation is a small deterministic brace-walker (no regex-on-CSS
// shortcuts, no dependencies). It handles nested @media blocks and skips
// anything it cannot parse by leaving the block verbatim — a malformed
// stylesheet degrades to unstyled, never to broken layout.
// ============================================================================

/** Selectors that should collapse onto the widget root itself. */
const ROOT_SELECTORS = new Set([':root', 'html', 'body', 'html, body', 'html,body'])

function scopeSelectorList(selector: string, scope: string): string {
  return selector
    .split(',')
    .map((raw) => {
      const sel = raw.trim()
      if (!sel) return sel
      // Idempotency: a selector already carrying the scope prefix passes
      // through unchanged (defensive — callers cache the scoped result, but
      // double-scoping would silently dead-match `.dhw-x .dhw-x …` rules).
      if (sel === scope || sel.startsWith(`${scope} `) || sel.startsWith(`${scope}.`) || sel.startsWith(`${scope}:`)) {
        return sel
      }
      if (ROOT_SELECTORS.has(sel.toLowerCase())) return scope
      if (sel.startsWith('&')) return scope + sel.slice(1) // nesting shorthand, mapped onto root
      if (sel.startsWith('@')) return sel // at-rules shouldn't appear here; keep verbatim
      return `${scope} ${sel}`
    })
    .filter(Boolean)
    .join(', ')
}

function scopeBlock(css: string, scope: string): string {
  let out = ''
  let buffer = ''
  let depth = 0

  for (let i = 0; i < css.length; i++) {
    const ch = css[i]

    if (ch === '{') {
      depth++
      if (depth === 1) {
        // `buffer` holds everything before the brace: the selector or the
        // at-rule prelude (possibly with trailing whitespace/comments).
        const prelude = buffer.trim()
        buffer = ''
        // Find the matching close brace for this block.
        let inner = ''
        let d = 1
        let j = i + 1
        for (; j < css.length && d > 0; j++) {
          if (css[j] === '{') d++
          else if (css[j] === '}') d--
          if (d > 0) inner += css[j]
        }
        i = j - 1 // loop's i++ lands on the char after the close brace
        depth = 0 // the whole block was consumed above; back to top level

        if (prelude.startsWith('@keyframes') || prelude.startsWith('@font-face') || prelude.startsWith('@property')) {
          // Inner content is NOT a selector list — emit verbatim.
          out += `${prelude} {${inner}}`
        } else if (prelude.startsWith('@')) {
          // @media / @supports / @container / @layer — recurse into the body.
          out += `${prelude} {${scopeBlock(inner, scope)}}`
        } else if (prelude) {
          const selectors = scopeSelectorList(prelude, scope)
          out += selectors ? `${selectors} {${inner}}` : ''
        }
        continue
      }
    }

    if (ch === '}') depth = Math.max(0, depth - 1)
    if (depth === 0) buffer += ch
    else if (depth > 1) buffer += ch
  }

  // Trailing content without a block (stray declarations) — dropped by design.
  return out
}

/**
 * Prefix every rule in a widget stylesheet with the given scope class.
 * Comments are stripped first — a leading docs comment would otherwise ride
 * along inside the first selector list and produce a dead double-descendant
 * rule. Idempotent for already-scoped selectors (see scopeSelectorList).
 */
export function scopeCss(css: string, scopeClass: string): string {
  const scope = scopeClass.startsWith('.') ? scopeClass : `.${scopeClass}`
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return scopeBlock(bare, scope)
}
