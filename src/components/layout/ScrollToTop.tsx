// ScrollToTop — the round glass affordance docked bottom-left. Chrome
// rebuild, Phase A. The root layout owns the single scroll hub (capture
// listener on the frame's <main> scroller) and passes this button its two
// inputs: when to show, and where to scroll.
import type { JSX } from '@solidjs/web'
import { ArrowUp } from '@/components/icons'

interface ScrollToTopProps {
        show: boolean
        onclick: () => void
}

export default function ScrollToTop(props: ScrollToTopProps): JSX.Element {
        return (
                <button
                        onClick={props.onclick}
                        aria-label="Scroll to top"
                        class={
                                'fixed bottom-20 left-5 lg:bottom-[88px] lg:left-6 z-[80] grid place-items-center size-10 rounded-full glass-strong elev-2 border border-border text-muted-foreground hover:text-foreground transition-all ' +
                                (props.show ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none')
                        }
                >
                        <ArrowUp class="size-4" />
                </button>
        )
}
