import { Show, createSignal, createEffect } from 'solid-js'
import type { JSX } from '@solidjs/web'

/**
 * Port of Svelte's `{#key expr} … {/key}` block: whenever `value` changes,
 * the children are DESTROYED and RECREATED (fresh DOM, fresh state, scroll
 * position resets, enter animations replay).
 *
 * Children MUST be a function so each invocation creates a brand-new JSX
 * tree — passing a static element would let Solid diff/reuse the nodes:
 *
 *   <Key value={location.pathname}>{() => <main>…</main>}</Key>
 *
 * PORT-NOTE (Solid 2.0-rc): the 1.x `createComputed(on(...))` pattern became
 * the 2.0 compute/effect split — the compute tracks `props.value`, the apply
 * phase bumps the version signal; `{ defer: true }` preserves the original
 * "no remount on the initial value" behavior. The keyed `<Show>` re-invokes
 * the children thunk per version, mounting a fresh tree (old nodes disposed).
 */
export function Key<T>(props: { value: T; children: () => JSX.Element }): JSX.Element {
  // Version 1 = "initial value already rendered" — the deferred effect only
  // bumps it on CHANGES, so the first paint must see a truthy version.
  const [version, setVersion] = createSignal(1)
  createEffect(
    () => props.value,
    () => {
      setVersion((v) => v + 1)
    },
    { defer: true },
  )
  return (
    <Show when={version()} keyed>
      {(_v: number) => props.children()}
    </Show>
  )
}
