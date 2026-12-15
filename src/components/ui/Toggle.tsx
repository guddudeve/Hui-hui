import type { JSX } from '@solidjs/web'
import { cn } from '@/lib/utils'

// Monochrome switch — the knob must be legible in BOTH states. The track
// turns white when checked, so the knob inverts to near-black. Knob is
// centered via flex-safe absolute math; translate-[22px] lands it flush right.
interface ToggleProps {
        checked: boolean
        onchange: (v: boolean) => void
        label?: string
}

export default function Toggle(props: ToggleProps): JSX.Element {
        return (
                // Checked track rides the accent tint layer (app.css) — in the core "mono"
                // theme --tint-signal IS the same white as --primary, so this is a no-op
                // until the user picks a tint in Settings → Appearance.
                // PORT-NOTE: Solid 2 needs the string form for aria-checked — a bare
                // boolean would set aria-checked="" instead of "true"/"false".
                <button
                        type="button"
                        role="switch"
                        aria-checked={props.checked ? 'true' : 'false'}
                        aria-label={props.label}
                        onClick={() => props.onchange(!props.checked)}
                        class={cn(
                                'relative h-6 w-11 shrink-0 cursor-pointer rounded-full border border-border transition-colors duration-300 outline-none focus-visible:ring-2 focus-visible:ring-white/40',
                                props.checked ? 'bg-primary' : 'bg-white/10'
                        )}
                        style={props.checked ? 'background: var(--tint-signal)' : undefined}
                >
                        <span
                                class={cn(
                                        'absolute left-0.5 top-1/2 size-4 rounded-full -translate-y-1/2 transition-all duration-300 ease-out',
                                        props.checked ? 'translate-x-[22px] bg-primary-foreground' : 'translate-x-0 bg-cream'
                                )}
                        ></span>
                </button>
        )
}
