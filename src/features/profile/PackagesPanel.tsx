// ============================================================================
// PackagesPanel — the package-management interface (master-spec §9/§11K).
// ----------------------------------------------------------------------------
// Backed by services/packages.service.solid.ts (reactive install graph over
// the validated catalog in definitions/packages.json). Everything here is a
// SIMULATED local registry — no network — and says so honestly (spec §11E).
//
// Capabilities demonstrated:
//   - enable/disable per package (locked system packages excepted) — takes
//     effect instantly on the dashboard (gated widgets render placeholders)
//     and on the Learning/Focus sections
//   - update availability (catalog `latest` > installed) with a simulated
//     install delay, rollback history, and the guarantee that user overrides
//     (dashboard layout, widget spans, settings) always survive
//   - dependency + runtime compatibility warnings surfaced per package
//   - "Restore defaults" to clear the entire user install layer
// ============================================================================
import { For, Show, createMemo, createSignal, untrack } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { Package, Cpu, Palette, Boxes, LayoutGrid, AlertTriangle, RefreshCw, History, RotateCcw, Check } from '@/components/icons'
import { GlassCard, Toggle } from '@/components/ui'
import { cn } from '@/lib/utils'
import type { IconComponent } from '@/lib/icon-type'
import {
        packages,
        setEnabled,
        applyUpdate,
        rollback,
        resetInstallState,
        dependentsOf,
} from '@/services/packages.service.solid'
import { catalogStats } from '@/platform/packages/package-manager'
import { manifestsByPackage } from '@/platform/widgets/widget-engine'
import type { ResolvedPackage } from '@/platform/packages/package-manager'
// PORT-NOTE: svelte-sonner → the ported @/lib/toast (single style, no
// success/error/info variants) — every variant call maps 1:1 to toast(msg, opts).
import { toast } from '@/lib/toast'

// Rendered with no props by SettingsPanel (the Svelte component had none either).
export default function PackagesPanel(): JSX.Element {
        const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40'

        const CATEGORY_ICONS: Record<ResolvedPackage['manifest']['category'], IconComponent> = {
                runtime: Cpu,
                themes: Palette,
                sections: Boxes,
                widgets: LayoutGrid,
        }
        const CATEGORY_LABELS: Record<ResolvedPackage['manifest']['category'], string> = {
                runtime: 'Runtime & system',
                themes: 'Runtime & system',
                sections: 'Sections',
                widgets: 'Widget suites',
        }

        const stats = createMemo(() => catalogStats(packages.resolved))
        const byCategory = createMemo(() => {
                const groups: Record<string, ResolvedPackage[]> = {}
                for (const pkg of packages.resolved) {
                        const key = pkg.manifest.category === 'themes' ? 'runtime' : pkg.manifest.category
                        ;(groups[key] ??= []).push(pkg)
                }
                // Sections first (the product areas), widget suites next, system last.
                const order = ['sections', 'widgets', 'runtime']
                return order.filter((k) => groups[k]?.length).map((k) => [k, groups[k]!] as const)
        })

        const widgetsIn = createMemo(() => manifestsByPackage())

        const [busyId, setBusyId] = createSignal<string | null>(null)

        function onToggle(pkg: ResolvedPackage, on: boolean): void {
                const ok = setEnabled(pkg.manifest.id, on)
                if (!ok) return
                if (on) {
                        toast(`${pkg.manifest.name} enabled`)
                } else {
                        const dependents = dependentsOf(pkg.manifest.id).filter((d) => d.enabled)
                        toast(`${pkg.manifest.name} disabled`, {
                                description:
                                        dependents.length > 0
                                                ? `${dependents.length} package${dependents.length === 1 ? '' : 's'} depend on it — their widgets degrade until you re-enable.`
                                                : 'Its widgets and sections switch to placeholders until re-enabled.',
                        })
                }
        }

        async function onUpdate(pkg: ResolvedPackage): Promise<void> {
                setBusyId(pkg.manifest.id)
                try {
                        const ok = await applyUpdate(pkg.manifest.id)
                        if (ok) {
                                toast(`${pkg.manifest.name} updated`, {
                                        description: `v${pkg.version} → v${pkg.manifest.latest} · your layout and settings were preserved.`,
                                })
                        }
                } finally {
                        setBusyId(null)
                }
        }

        function onRollback(pkg: ResolvedPackage): void {
                if (rollback(pkg.manifest.id)) {
                        toast(`${pkg.manifest.name} rolled back`, { description: `Restored v${pkg.history[0]}.` })
                }
        }

        function onReset(): void {
                resetInstallState()
                toast('Packages restored to shipped defaults', { description: 'Versions, enable states and history cleared.' })
        }

        return (
                <GlassCard class="p-5">
                        <p class="flex items-center gap-2 text-sm font-medium mb-4 pb-3 border-b border-border">
                                <span class="text-primary"><Package class="size-4" /></span> Packages
                        </p>

                        {/* Registry summary */}
                        <div class="flex flex-wrap items-center gap-2 mb-4">
                                <span class="text-[12px] px-2 py-1 rounded-full border bg-white/[0.03] border-border text-muted-foreground">
                                        {stats().enabled}/{stats().total} enabled
                                </span>
                                <Show when={stats().updates > 0}>
                                        <span class="text-[12px] px-2 py-1 rounded-full border bg-primary/15 border-primary/30 text-primary">
                                                {stats().updates} update{stats().updates === 1 ? '' : 's'} available
                                        </span>
                                </Show>
                                <Show when={stats().problems > 0}>
                                        <span class="text-[12px] px-2 py-1 rounded-full border bg-white/10 border-white/25 text-white/80">
                                                {stats().problems} with warnings
                                        </span>
                                </Show>
                                <button
                                        onClick={() => onReset()}
                                        class={cn('ml-auto flex items-center gap-1.5 rounded-full bg-white/[0.05] border border-border px-3 py-1.5 text-[12px] hover:bg-white/10 transition-colors', focusRing)}
                                >
                                        <RotateCcw class="size-3" aria-hidden="true" /> Restore defaults
                                </button>
                        </div>
                        <p class="text-[12px] text-muted-foreground mb-4 leading-relaxed">
                                A simulated local registry — enable, disable, update and roll back modular feature packages. Your dashboard
                                layout, widget spans and every setting are <span class="text-foreground/80">user overrides</span>: package
                                changes never touch them.
                        </p>

                        {/* Install graph by category */}
                        <div class="space-y-5">
                                <For each={byCategory()}>
                                        {([_category, group]) => (
                                                <div>
                                                        <p class="text-[12px] uppercase tracking-wider text-muted-foreground mb-1">{CATEGORY_LABELS[group[0]!.manifest.category as keyof typeof CATEGORY_LABELS]}</p>
                                                        <For each={group}>
                                                                {(pkg) => {
                                                                        // package rows are static registry entries — one-time snapshot
                                                                        // (untrack marks intent for STRICT_READ_UNTRACKED).
                                                                        const Icon = untrack(() => CATEGORY_ICONS[pkg.manifest.category])
                                                                        const widgetCount = () => widgetsIn()[pkg.manifest.id]?.length ?? 0
                                                                        return (
                                                                                <div class="flex items-start gap-3 py-2.5">
                                                                                        <span
                                                                                                class={cn(
                                                                                                        'grid place-items-center size-8 rounded-lg border shrink-0 transition-colors',
                                                                                                        pkg.enabled ? 'bg-white/10 border-white/20' : 'bg-white/[0.03] border-border opacity-50',
                                                                                                )}
                                                                                                aria-hidden="true"
                                                                                        >
                                                                                                <Icon class="size-4" />
                                                                                        </span>
                                                                                        <div class="flex-1 min-w-0">
                                                                                                <p class="text-sm truncate flex items-center gap-2 flex-wrap">
                                                                                                        {pkg.manifest.name}
                                                                                                        <span class="text-[12px] font-mono text-muted-foreground tabular">
                                                                                                                v{pkg.version}<Show when={pkg.updateAvailable}> <span class="text-primary">→ v{pkg.manifest.latest}</span></Show>
                                                                                                        </span>
                                                                                                        <Show when={pkg.manifest.locked}>
                                                                                                                <span class="rounded-full bg-white/10 border border-white/15 px-1.5 py-px text-[12px] uppercase tracking-wide text-white/70">
                                                                                                                        System
                                                                                                                </span>
                                                                                                        </Show>
                                                                                                        <Show when={!pkg.enabled}>
                                                                                                                <span class="rounded-full bg-white/[0.06] border border-border px-1.5 py-px text-[12px] uppercase tracking-wide text-muted-foreground">
                                                                                                                        Disabled
                                                                                                                </span>
                                                                                                        </Show>
                                                                                                </p>
                                                                                                <p class="text-[12px] text-muted-foreground">{pkg.manifest.description}</p>
                                                                                                <p class="text-[12px] text-muted-foreground/70 mt-0.5">
                                                                                                        {widgetCount() > 0 ? `${widgetCount()} widget${widgetCount() === 1 ? '' : 's'} · ` : ''}{pkg.manifest.permissions.length} permission{pkg.manifest.permissions.length === 1 ? '' : 's'}
                                                                                                        <Show when={pkg.manifest.releaseNotes}> · {pkg.manifest.releaseNotes}</Show>
                                                                                                </p>
                                                                                                <Show when={pkg.problems.length > 0}>
                                                                                                        <p class="flex items-center gap-1.5 text-[12px] text-white/75 mt-1">
                                                                                                                <AlertTriangle class="size-3 shrink-0" aria-hidden="true" />
                                                                                                                {pkg.problems[0]!.message}
                                                                                                                <Show when={pkg.problems.length > 1}> · +{pkg.problems.length - 1} more</Show>
                                                                                                        </p>
                                                                                                </Show>
                                                                                        </div>
                                                                                        <div class="flex items-center gap-2 shrink-0 pt-0.5">
                                                                                                <Show when={pkg.updateAvailable && pkg.enabled}>
                                                                                                        <button
                                                                                                                onClick={() => onUpdate(pkg)}
                                                                                                                disabled={busyId() === pkg.manifest.id}
                                                                                                                class={cn(
                                                                                                                        'flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-[12px] font-medium hover:opacity-90 transition-opacity',
                                                                                                                        focusRing,
                                                                                                                )}
                                                                                                        >
                                                                                                                <Show when={busyId() === pkg.manifest.id} fallback={<><RefreshCw class="size-3" aria-hidden="true" /> Update</>}>
                                                                                                                        <RefreshCw class="size-3 animate-spin" aria-hidden="true" /> Installing…
                                                                                                                </Show>
                                                                                                        </button>
                                                                                                </Show>
                                                                                                <Show when={pkg.history.length > 0}>
                                                                                                        <button
                                                                                                                onClick={() => onRollback(pkg)}
                                                                                                                aria-label={`Roll ${pkg.manifest.name} back to v${pkg.history[0]}`}
                                                                                                                title={`Roll back to v${pkg.history[0]}`}
                                                                                                                class={cn(
                                                                                                                        'grid place-items-center size-8 rounded-full bg-white/[0.05] border border-border text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors',
                                                                                                                        focusRing,
                                                                                                                )}
                                                                                                        >
                                                                                                                <History class="size-3.5" aria-hidden="true" />
                                                                                                        </button>
                                                                                                </Show>
                                                                                                <Show when={pkg.manifest.locked} fallback={
                                                                                                        <Toggle
                                                                                                                checked={pkg.enabled}
                                                                                                                onchange={(v) => onToggle(pkg, v)}
                                                                                                                label={`Enable ${pkg.manifest.name}`}
                                                                                                        />
                                                                                                }>
                                                                                                        <span class="grid place-items-center size-8 rounded-full bg-white/[0.03] border border-border text-muted-foreground" title="System packages cannot be disabled">
                                                                                                                <Check class="size-3.5" aria-hidden="true" />
                                                                                                        </span>
                                                                                                </Show>
                                                                                        </div>
                                                                                </div>
                                                                        )
                                                                }}
                                                        </For>
                                                </div>
                                        )}
                                </For>
                        </div>
                </GlassCard>
        )
}
