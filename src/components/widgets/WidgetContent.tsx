import { createMemo, Show, Errored, type Component } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { WIDGET_REGISTRY } from './registry'
import { widgetStatus, manifestFor } from '@/platform/widgets/widget-engine'
import { isEnabled } from '@/services/packages.service.solid'
import { appStore } from '@/state/store'
import { toast } from '@/lib/toast'
import { Puzzle, RefreshCw } from '@/components/icons'

// Dispatcher — mounts the registered widget for a tile type. BentoGrid
// (the Playground editor + any direct mosaic consumer) renders one of these
// per dashboard tile.
//
// Spec §8/§19 compliance on EVERY render path — not just the page engine
// (PageRenderer), which gates + isolates widgets in its own branch. The
// BentoGrid path used to mount the raw component with no gate and no error
// boundary, so a disabled package rendered fully on /playground while Home
// showed the placeholder, and a single throwing widget could blank the
// whole mosaic. This renderer now mirrors PageRenderer's contract:
//
//   • package gate — a widget whose owning package is disabled renders a
//     labeled "Package disabled" placeholder with a one-click Settings
//     affordance (identical messaging to PageRenderer).
//   • error isolation — a widget that throws renders a retry tile instead
//     of unmounting the whole board (Errored boundary, §19).
//
// PORT-NOTE: svelte:boundary → Solid 2.0's <Errored> (same
// failed(error, reset) fallback surface); toast from svelte-sonner →
// '@/lib/toast'.
export default function WidgetContent(props: { type: string }): JSX.Element {
	// The dispatcher forwards `type` to the component; the bare `Component`
	// registry type keeps zero-prop widgets and WidgetHtml (whose `type` prop
	// is optional) mutually assignable, so widen it here for the JSX call.
	type WidgetComponent = Component<{ type?: string }>
	const Def = createMemo<WidgetComponent | undefined>(() => WIDGET_REGISTRY[props.type]?.component)
	const status = createMemo(() => widgetStatus(props.type, isEnabled))
	const manifest = createMemo(() => manifestFor(props.type))

	function enablePackage(): void {
		const packageId = manifest()?.package ?? props.type
		appStore.getState().jumpToSettings()
		toast('Package disabled', { description: `Enable ${packageId} in Settings → Packages.` })
	}

	return (
		<Show
			when={status() === 'ok' && Def()}
			keyed
			fallback={
				<Show
					when={status() === 'disabled' && manifest()}
					keyed
					fallback={
						// Unknown widget type (missing package / typo): honest, quiet.
						<div class="flex h-full items-center gap-2.5 text-muted-foreground">
							<span class="grid place-items-center size-8 rounded-lg border border-dashed border-white/15">
								<Puzzle class="size-3.5" aria-hidden="true" />
							</span>
							<p class="text-[12px] leading-relaxed">
								Unknown widget <span class="tabular text-foreground/80">{props.type}</span> — its package may be missing.
							</p>
						</div>
					}
				>
					{(m) => (
						// Owning package disabled (Settings → Packages): quiet, labeled,
						// one click away from re-enabling — matches PageRenderer.
						<div class="flex h-full flex-col items-start justify-center gap-2.5">
							<span class="grid place-items-center size-9 rounded-xl bg-white/[0.05] text-muted-foreground ring-1 ring-white/[0.07]">
								<Puzzle class="size-4" aria-hidden="true" />
							</span>
							<div>
								<p class="text-[13px] font-medium">{m.name}</p>
								<p class="mt-0.5 text-[12px] text-muted-foreground">
									The <span class="text-foreground/80">{m.package}</span> package is disabled.
								</p>
							</div>
							<button
								type="button"
								onClick={enablePackage}
								class="mt-1 rounded-full bg-white/[0.07] px-3 py-1.5 text-[12px] font-medium ring-1 ring-white/10 transition-colors hover:bg-white/10"
							>
								Enable in Settings
							</button>
						</div>
					)}
				</Show>
			}
		>
			{(Widget) => (
				<Errored
					fallback={(error, reset) => (
						<div class="flex h-full flex-col items-start justify-center gap-2 text-left" role="alert">
							<p class="text-[13px] font-medium">{manifest()?.name ?? props.type} hit a snag</p>
							<p class="text-[12px] leading-relaxed text-muted-foreground">
								{(() => {
									const e = error()
									return e instanceof Error ? e.message : 'The widget failed to render.'
								})()}
							</p>
							<button
								type="button"
								onClick={reset}
								class="mt-1 flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1.5 text-[12px] font-medium ring-1 ring-white/10 transition-colors hover:bg-white/10"
							>
								<RefreshCw class="size-3" aria-hidden="true" /> Try again
							</button>
						</div>
					)}
				>
					{/* type is forwarded so template-backed widgets (WidgetHtml) can resolve
						their package; compiled widgets simply don't declare it. */}
					<Widget type={props.type} />
				</Errored>
			)}
		</Show>
	)
}
