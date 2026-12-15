import { createEffect, createMemo, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { getHtmlTemplate, templateHtml, ensureTemplateStyles } from '@/platform/widgets/html-packages'
import { Puzzle } from '@/components/icons'

// ============================================================================
// WidgetHtml — renders an HTML template widget package (master-spec §8).
// ----------------------------------------------------------------------------
// The Solid-side half of the html-packages pipeline. Receives the registry
// type (forwarded by WidgetContent), resolves the template, and renders the
// sanitized markup inside the namespaced root the scoped CSS expects.
//
// Lifecycle (mirrors compiled widgets):
//   ok       → sanitized markup inside .dhw-<id> (styles injected once)
//   missing  → unknown type or template pipeline empty → quiet placeholder
//   error    → impossible-by-construction (sanitize cannot throw) and the
//              tile's Errored boundary still guards the render
//
// SSR: DOMParser is unavailable on the server, so templateHtml() returns
// null there — the shell renders inert and fills content at hydration.
// ============================================================================
export default function WidgetHtml(props: { type?: string }): JSX.Element {
        // Optional with a safe default: the dispatcher (WidgetContent) always
        // forwards the tile type, but a bare `<WidgetHtml />` must stay type-
        // assignable to the registry's zero-prop Component contract.
        const template = createMemo(() => getHtmlTemplate(props.type ?? ''))
        const html = createMemo(() => templateHtml(props.type ?? ''))

        createEffect(
                () => template(),
                (t) => {
                        if (t) ensureTemplateStyles(t)
                },
        )

        return (
                <Show
                        when={template()}
                        fallback={
                                <div class="flex h-full min-h-24 flex-col items-center justify-center gap-2 text-center">
                                        <Puzzle class="size-5 text-muted-foreground/50" aria-hidden="true" />
                                        <span class="text-[12px] font-medium tracking-wide text-muted-foreground/60">Template unavailable</span>
                                </div>
                        }
                >
                        {(t) => (
                                <Show
                                        when={html()}
                                        keyed
                                        fallback={
                                                // SSR shell — content hydrates in on the client
                                                <div class={t().scopeClass} aria-hidden="true"></div>
                                        }
                                >
                                        {(h) => (
                                                // PORT-NOTE: the original rendered the markup as a child of the
                                                // scoped root ({@html html}) — innerHTML goes directly on that
                                                // root so the .dhw-<id> scoping (including child selectors)
                                                // applies exactly as before.
                                                // eslint-disable-next-line solid/no-innerhtml -- content passed the platform allowlist sanitizer
                                                <div class={t().scopeClass} data-dhw-version={t().version} innerHTML={h} />
                                        )}
                                </Show>
                        )}
                </Show>
        )
}
