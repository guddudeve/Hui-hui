// ============================================================================
// DEFINITION SCHEMAS — zod runtime validation for every JSON definition
// (master-spec §6: "JSON must never execute arbitrary JavaScript"; §10:
// "Validate external configuration").
// ----------------------------------------------------------------------------
// Definitions are DATA. Before any engine touches them they pass through these
// schemas; failures raise ValidationError with a readable issue list, and the
// engines degrade gracefully (missing widgets render placeholder tiles,
// invalid page definitions fall back — never a hard crash, spec §19).
// ============================================================================

import { z } from 'zod'
import { isSpanToken } from '@/platform/widgets/spans'

// --- Primitives -----------------------------------------------------------------

const semverString = z
  .string()
  .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/, 'Expected semver (e.g. 1.2.0)')
const rangeString = z
  .string()
  .min(1)
  .refine((s) => s.trim().split(/\s+/).every((p) => p === '*' || /^(>=|<=|>|<|=|\^|~)?\d/.test(p)), {
    message: 'Expected a semver range (e.g. ">=1.0.0 <2.0.0" or "^1.0.0")',
  })
const idString = z
  .string()
  // Lowercase-first, then kebab OR camel (widget registry types are camelCase
  // — 'kpiRow', 'nextClass' — while page/region/nav ids are kebab-case).
  .regex(/^[a-z][a-zA-Z0-9-]*$/, 'Expected a lowercase-first id (kebab or camelCase)')
const dotIdString = z.string().regex(/^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*)+$/, 'Expected a dotted id (e.g. delta.widgets.insight)')

/**
 * Meta-pointer integrity (master-spec §6): every definition declares WHICH
 * schema family it claims to satisfy. The pointer is pinned to its literal —
 * a tampered/stale `$schema` (e.g. "delta.page/999") now fails validation
 * instead of being silently stripped by zod's unknown-key policy.
 */
const schemaPointer = (family: string) => z.literal(`delta.${family}/1`)

// --- Widget manifests (definitions/widgets.json) -----------------------------------

export const widgetManifestSchema = z.object({
  type: idString,
  package: dotIdString,
  name: z.string().min(1).max(60),
  description: z.string().min(1).max(200),
  version: semverString,
  span: z.string().refine(isSpanToken, { message: 'Unknown span token' }),
  mobileMinH: z.number().int().min(80).max(720),
  category: idString,
})

export const widgetCatalogSchema = z.object({
  $schema: schemaPointer('widgets'),
  widgets: z.array(widgetManifestSchema).min(1),
})

export type WidgetManifestInput = z.infer<typeof widgetManifestSchema>

// --- Package manifests (definitions/packages.json) -----------------------------------

export const packageManifestSchema = z.object({
  id: dotIdString,
  name: z.string().min(1).max(60),
  description: z.string().min(1).max(300),
  category: z.enum(['runtime', 'widgets', 'sections', 'themes']),
  version: semverString,
  latest: semverString,
  runtime: rangeString,
  dependencies: z.record(z.string(), z.string()),
  permissions: z.array(z.string()),
  locked: z.boolean().optional(),
  releaseNotes: z.string().optional(),
})

export const packageCatalogSchema = z.object({
  $schema: schemaPointer('packages'),
  packages: z.array(packageManifestSchema).min(1),
})

export type PackageManifestInput = z.infer<typeof packageManifestSchema>

// --- Page definitions (definitions/pages/*.json) --------------------------------------

export const pageLayoutSchema = z.object({
  type: z.literal('grid'),
  columns: z.number().int().min(1).max(12),
  mobileColumns: z.number().int().min(1).max(4),
  /** Tailwind gap utility TOKEN (validated against a closed set below). */
  gap: z.enum(['gap-3', 'gap-4', 'gap-5']),
  rowUnitPx: z.number().int().min(64).max(240),
  dense: z.boolean(),
})

export const widgetInstanceSchema = z.object({
  id: z.string().min(1),
  type: idString,
  span: z.string().refine(isSpanToken, { message: 'Unknown span token' }).optional(),
})

export const pageRegionSchema = z.object({
  id: idString,
  title: z.string().max(60).optional(),
  widgets: z.array(widgetInstanceSchema).min(1),
})

export const pageDefinitionSchema = z.object({
  $schema: schemaPointer('page'),
  id: idString,
  version: semverString,
  title: z.string().min(1).max(60),
  runtime: rangeString,
  permissions: z.array(z.string()),
  layout: pageLayoutSchema,
  regions: z.array(pageRegionSchema).min(1),
})

export type PageDefinitionInput = z.infer<typeof pageDefinitionSchema>

// --- Navigation (definitions/navigation.json) -------------------------------------------

const navigationGroupSchema = z.object({
  id: idString,
  label: z.string().min(1).max(40),
})

export const navigationDestinationSchema = z.object({
  id: idString,
  label: z.string().min(1).max(40),
  icon: z.string().min(1),
  route: z.string().regex(/^\/[a-z]/, 'Expected a route path'),
  group: idString,
  shortcut: z.string().max(2).optional(),
  description: z.string().min(1).max(120),
})

export const navigationSchema = z.object({
  $schema: schemaPointer('navigation'),
  groups: z.array(navigationGroupSchema).min(1),
  destinations: z.array(navigationDestinationSchema).min(1),
})

export type NavigationInput = z.infer<typeof navigationSchema>

// --- Permissions (definitions/permissions.json) --------------------------------------------

export const permissionsSchema = z.object({
  $schema: schemaPointer('permissions'),
  permissions: z
    .array(
      z.object({
        id: dotIdString,
        label: z.string().min(1).max(60),
        description: z.string().min(1).max(200),
      }),
    )
    .min(1),
})

// --- Application (definitions/application.json) --------------------------------------------

export const applicationSchema = z.object({
  $schema: schemaPointer('application'),
  id: idString,
  name: z.string().min(1).max(60),
  tagline: z.string().min(1).max(120),
  version: semverString,
  runtime: semverString,
  runtimeRange: rangeString,
  defaultTheme: idString,
  storageNamespace: z.string().min(1),
  description: z.string().min(1),
})

export type ApplicationInput = z.infer<typeof applicationSchema>

// --- Shared helper: zod issues → readable strings --------------------------------------------

export function issueStrings(error: z.ZodError): string[] {
  return error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
}
