// ============================================================================
// RUNTIME — application identity + boot contract (master-spec §4B).
// ----------------------------------------------------------------------------
// The one place the application's declarative identity is validated and
// exposed: app version, RUNTIME version (the compatibility baseline packages
// declare against), storage namespace, theme. Engines and the package manager
// read `RUNTIME` — nothing hardcodes these values a second time.
// ============================================================================

import applicationJson from '@/data/definitions/application.json'
import { applicationSchema, issueStrings } from '@/platform/schemas/definitions.schema'
import { ValidationError } from '@/platform/core/errors'
import { logger } from '@/platform/core/logger'
import { Registry } from '@/platform/core/registry'

const log = logger.scoped('runtime')

const parsed = applicationSchema.safeParse(applicationJson)
if (!parsed.success) {
  throw new ValidationError('definitions/application.json failed schema validation', issueStrings(parsed.error))
}
const app = parsed.data

/** The validated application identity + runtime compatibility baseline. */
export const RUNTIME = {
  id: app.id,
  name: app.name,
  tagline: app.tagline,
  /** Human-facing app version (shown in statusbar / about). */
  appVersion: app.version,
  /** The PLATFORM runtime version packages declare ranges against. */
  version: app.runtime,
  runtimeRange: app.runtimeRange,
  defaultTheme: app.defaultTheme,
  storageNamespace: app.storageNamespace,
  description: app.description,
} as const

/**
 * The cross-module component registry (spec §4B "Component registry"). Pages
 * and sections may register named components here at boot; the page engine
 * resolves widget components through the widget engine's own registry join
 * (manifests + widget-content/registry.ts), so this registry currently serves
 * future extension points (custom page templates, extension-provided slots).
 */
export const componentRegistry = new Registry<string>('delta:components', (v) => v)

let booted = false

/** Idempotent boot marker — the layout calls this once; engines log their load. */
export function bootRuntime(): void {
  if (booted) return
  booted = true
  log.info(`${RUNTIME.name} v${RUNTIME.appVersion} · runtime ${RUNTIME.version}`, {
    packages: 'see package-manager',
  })
}
