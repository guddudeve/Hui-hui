// Reactive bridge: the vanilla zustand store (full business logic, persist
// middleware, migrations) projected into a Solid 2.0 store.
//
// Reading `app.foo.bar` in JSX / a memo / an effect is tracked granularly —
// only slices that actually change on an emit invalidate. Actions are called
// directly: `app.setTab('tests')`, `app.addNote(n)`.
//
// NEVER destructure reactive primitives out of `app` at the top of a
// component (const { activeTab } = app snapshots the value) — access through
// `app.activeTab` so the property read stays tracked.

import { createRoot, createStore, reconcile } from 'solid-js'
import { appStore, type DeltaState } from './store'
import type { SubjectId } from '../data/content/content-types'

// PORT-NOTE (Solid 2.0-rc): `app` is reconciled from the zustand emit stream.
// Store writes must run UNOWNED — emits can fire from any caller's scope
// (component effects, layout onSettled bodies…), and stores do not honor the
// signal `ownedWrite` option. Each emit is therefore applied on a microtask,
// outside every owner, exactly matching the original post-emit semantics.
export const [app, setApp] = createStore<DeltaState>({ ...appStore.getState() })

export const [derived, setDerived] = createStore({
        subjectProgress: {} as Record<SubjectId, number>,
        totalHours: 0,
})

// Module-scope root so the subscription is never disposed (the original
// $effect.root served the same purpose). reconcile adopts each emitted
// zustand state as the store's backing, value-notifying only changed keys —
// the Object.assign-per-emit equivalent, but diffed.
createRoot(() => {
        appStore.subscribe((s) => {
                queueMicrotask(() => {
                        setApp(reconcile(s, null))
                        try {
                                // PORT-NOTE (Solid 2.0-rc diagnostics): reconcile — not a
                                // fresh-record assign — so unchanged subjectProgress leaves
                                // keep identity and their readers never re-run (avoids the
                                // IMMUTABLE_UPDATE_IN_STORE spread-copy cost on every emit).
                                setDerived(reconcile({ subjectProgress: s.subjectProgress(), totalHours: s.totalHours() }))
                        } catch {
                                /* pre-hydration slices not ready yet */
                        }
                })
        })
})

// Compatibility helpers — same names the React code imported, now reading the
// tracked store mirror (call them during component init / inside a memo).
export function useSubjectProgress(): Record<SubjectId, number> {
        return derived.subjectProgress
}

export function useTotalHours(): number {
        return derived.totalHours
}

export function useMyPoints(): { points: number; pointsToday: number } {
        return { points: app.points, pointsToday: app.pointsToday }
}

// Dev-only QA handle: lets agent-browser / console drive the store directly
// (`__deltaStore.getState().setTab('syllabus')`) instead of fragile UI clicks.
// Fully erased in production builds.
if (import.meta.env.DEV) {
        ;(window as unknown as { __deltaStore: typeof appStore }).__deltaStore = appStore
}
