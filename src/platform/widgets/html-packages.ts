// ============================================================================
// HTML WIDGET PACKAGES — declarative template widgets (master-spec §8).
// ----------------------------------------------------------------------------
// Alongside the compiled Svelte widgets, packages may ship pure HTML template
// widgets. Each package is a folder under src/data/widget-packages/:
//
//     quote-card/
//       widget.json   → template manifest: id, type, version, data contract
//       widget.html   → markup with {{token}} placeholders (DATA, not code)
//       widget.css    → optional stylesheet, namespaced at load (css-scope)
//
// Safety model (the reason this exists):
//   1. {{tokens}} are substituted from the widget.json `data` object with
//      HTML-escaped string values — a template can read ITS OWN declarative
//      data, never the store, never user input, never JavaScript.
//   2. The substituted markup passes the allowlist sanitizer (sanitize.ts)
//      before reaching the DOM — hostile markup is inert.
//   3. The stylesheet is scoped under .dhw-<id> at load — zero global reach.
//   4. The owning package in definitions/packages.json gates the widget:
//      disabling delta.widgets.custom removes it through the same lifecycle
//      every compiled widget follows.
//
// The folder set is discovered with import.meta.glob at build time — dropping
// a new folder + adding its widgets.json manifest entry is the whole install
// flow. Manifests are zod-validated at module load: a corrupt bundled
// definition is a build-time bug and fails fast (same policy as the engines).
// ============================================================================

import { z } from 'zod'
import { ValidationError } from '@/platform/core/errors'
import { logger } from '@/platform/core/logger'
import { sanitizeHtml, escapeHtml } from './sanitize'
import { scopeCss } from './css-scope'

const log = logger.scoped('html-packages')

// --- Manifest schema (the folder-level widget.json) ------------------------------

const idPattern = /^[a-z][a-z0-9-]*$/
const typePattern = /^[a-z][a-zA-Z0-9]*$/
const packagePattern = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*)+$/

const htmlWidgetManifestSchema = z.object({
  /** Folder id (kebab-case) — must match the containing folder name. */
  id: z.string().regex(idPattern, 'Expected a kebab-case id (e.g. quote-card)'),
  /** Registry type (camelCase) — must match the widgets.json catalog entry. */
  type: z.string().regex(typePattern, 'Expected a camelCase registry type (e.g. quoteCard)'),
  /** Owning package id (dotted). */
  package: z.string().regex(packagePattern, 'Expected a dotted package id (e.g. delta.widgets.custom)'),
  version: z.string().regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/, 'Expected semver (e.g. 1.0.0)'),
  /** Declarative data context for {{token}} substitution (strings/numbers only). */
  data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
})

export type HtmlWidgetManifest = z.infer<typeof htmlWidgetManifestSchema>

export interface HtmlWidgetTemplate {
  id: string
  type: string
  package: string
  version: string
  /** Raw template markup with {{token}} placeholders (not yet substituted). */
  markup: string
  /** Namespaced stylesheet, ready to inject (already scoped + minified-ish). */
  css: string | null
  /** CSS scope class applied to the widget root (`.dhw-<id>`). */
  scopeClass: string
  /** Static declarative data context from the manifest. */
  data: Record<string, string | number | boolean>
}

// --- Token substitution ----------------------------------------------------------

const TOKEN_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g

/**
 * Replace {{token}} placeholders with HTML-escaped values from the declarative
 * data context. Unknown tokens become empty strings (and warn once here, at
 * load-time callers, not per render).
 */
export function substituteTokens(markup: string, data: Record<string, string | number | boolean>): string {
  return markup.replace(TOKEN_RE, (_whole, key: string) => {
    if (!(key in data)) {
      log.warn(`template token "{{${key}}}" has no data entry — substituted as empty`)
      return ''
    }
    return escapeHtml(String(data[key]))
  })
}

// --- Package discovery (build-time glob, eager) ------------------------------------

const HTML_FILES = import.meta.glob('/src/data/widget-packages/*/widget.html', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const CSS_FILES = import.meta.glob('/src/data/widget-packages/*/widget.css', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const JSON_FILES = import.meta.glob('/src/data/widget-packages/*/widget.json', {
  import: 'default',
  eager: true,
}) as Record<string, unknown>

function folderOf(path: string): string {
  const match = path.match(/\/([^/]+)\/widget\.(json|html|css)$/)
  return match?.[1] ?? ''
}

function loadTemplates(): Record<string, HtmlWidgetTemplate> {
  const templates: Record<string, HtmlWidgetTemplate> = {}

  for (const [path, manifest] of Object.entries(JSON_FILES)) {
    const folder = folderOf(path)
    const parsed = htmlWidgetManifestSchema.safeParse(manifest)
    if (!parsed.success) {
      throw new ValidationError(
        `widget-packages/${folder}/widget.json failed schema validation`,
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      )
    }
    const m = parsed.data
    if (m.id !== folder) {
      throw new ValidationError(`widget-packages/${folder}/widget.json: id "${m.id}" does not match folder name`)
    }

    const htmlPath = `/src/data/widget-packages/${folder}/widget.html`
    const markup = HTML_FILES[htmlPath]
    if (markup === undefined) {
      throw new ValidationError(`widget-packages/${folder}: manifest declares a template but widget.html is missing`)
    }

    const cssPath = `/src/data/widget-packages/${folder}/widget.css`
    const rawCss = (CSS_FILES[cssPath] as string | undefined) ?? null
    const scopeClass = `dhw-${m.id}`

    if (templates[m.type]) {
      log.warn(`duplicate html widget type "${m.type}" (${folder}) — last template wins`)
    }

    templates[m.type] = {
      id: m.id,
      type: m.type,
      package: m.package,
      version: m.version,
      markup,
      css: rawCss === null ? null : scopeCss(rawCss, scopeClass),
      scopeClass,
      data: m.data ?? {},
    }
  }

  // Templates whose markup exists but whose manifest doesn't are dead weight —
  // surface them loudly so the pairing rule stays enforced.
  for (const path of Object.keys(HTML_FILES)) {
    const folder = folderOf(path)
    if (!Object.values(templates).some((t) => t.id === folder)) {
      log.warn(`widget-packages/${folder}/widget.html has no widget.json manifest — package is not mounted`)
    }
  }

  return templates
}

export const HTML_WIDGET_TEMPLATES: Readonly<Record<string, HtmlWidgetTemplate>> = loadTemplates()

export function getHtmlTemplate(type: string): HtmlWidgetTemplate | null {
  return HTML_WIDGET_TEMPLATES[type] ?? null
}

// --- Render pipeline (browser-only, cached per type) ---------------------------------

const SANITIZED_CACHE = new Map<string, string>()

/**
 * The final, substitution-applied, sanitized markup for a template type.
 * Returns null on the server (DOMParser is unavailable there — WidgetHtml
 * renders an inert shell during SSR and fills content at hydration) and for
 * unknown types.
 */
export function templateHtml(type: string): string | null {
  const template = HTML_WIDGET_TEMPLATES[type]
  if (!template) return null
  const cached = SANITIZED_CACHE.get(type)
  if (cached !== undefined) return cached
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') return null

  const html = sanitizeHtml(substituteTokens(template.markup, template.data))
  SANITIZED_CACHE.set(type, html)
  return html
}

/**
 * Inject the namespaced stylesheet for a template exactly once per document.
 * Called from client effects only — a no-op without a document.
 */
export function ensureTemplateStyles(template: HtmlWidgetTemplate): void {
  if (typeof document === 'undefined' || !template.css) return
  if (document.querySelector(`style[data-dhw="${template.id}"]`)) return
  const style = document.createElement('style')
  style.dataset.dhw = template.id
  style.textContent = template.css
  document.head.appendChild(style)
}
