// ============================================================================
// WIDGET SPANS — the declarative span token vocabulary.
// ----------------------------------------------------------------------------
// Widget manifests and page definitions reference spans by TOKEN ("half",
// "hero"…), never by raw Tailwind classes. This module owns the token→class
// mapping, which keeps three guarantees:
//   1. JSON can never inject arbitrary CSS classes (spec §6: validated,
//      declarative action/style system — no strings-as-code).
//   2. The literal Tailwind class strings live in THIS scanned source file, so
//      the Tailwind 4 compiler always sees them (dynamic concatenation of
//      classes elsewhere would silently produce dead classes).
//   3. The Customize UI can offer "resize" by cycling a closed token set.
// The tokens mirror the bento bands documented in bento.svelte (Task 38).
// ============================================================================

/** Token → responsive grid classes on the 4-column / 112px-row bento grid. */
export const SPAN_CLASSES = {
  /** Half width on tablets AND desktop (the identity strip pair). */
  half: 'sm:col-span-2',
  /** Full width across all four desktop columns. */
  full: 'sm:col-span-2 lg:col-span-4',
  /** Hero chart: 2 cols, 2 rows on tablets, 3 rows on desktop. */
  hero: 'sm:col-span-2 sm:row-span-2 lg:row-span-3',
  /** Half width, three rows tall (the monthly gauge). */
  'half-3r': 'sm:col-span-2 sm:row-span-3',
  /** Half width, two rows tall (the standard 2×2 tile). */
  'half-2r': 'sm:col-span-2 sm:row-span-2',
  /** One column, two rows tall (the dense telemetry tail). */
  'third-2r': 'sm:row-span-2',
} as const

export type SpanToken = keyof typeof SPAN_CLASSES

/** Closed set — the Customize resizer cycles through exactly this order. */
export const SPAN_TOKENS: SpanToken[] = ['third-2r', 'half-2r', 'half', 'half-3r', 'full', 'hero']

export function isSpanToken(value: string): value is SpanToken {
  return value in SPAN_CLASSES
}

/** Human labels for the Customize affordance. */
export const SPAN_LABELS: Record<SpanToken, string> = {
  half: 'Wide',
  full: 'Full width',
  hero: 'Hero',
  'half-3r': 'Tall wide',
  'half-2r': 'Square large',
  'third-2r': 'Compact',
}

/** Cycle to the next span token in the declared order (wrap-around). */
export function nextSpanToken(current: SpanToken): SpanToken {
  const i = SPAN_TOKENS.indexOf(current)
  // The modulo of a positive length always lands on a valid index.
  return SPAN_TOKENS[(i + 1) % SPAN_TOKENS.length]!
}
