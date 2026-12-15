import { createMemo } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { cn } from '@/lib/utils'

interface ProgressRingProps {
        value: number // 0..1
        size?: number
        stroke?: number
        class?: string
        trackClass?: string
        valueClass?: string
        children?: JSX.Element
}

export default function ProgressRing(props: ProgressRingProps): JSX.Element {
        const size = () => props.size ?? 64
        const stroke = () => props.stroke ?? 6
        const r = createMemo(() => (size() - stroke()) / 2)
        const c = createMemo(() => 2 * Math.PI * r())
        const offset = createMemo(() => c() * (1 - Math.max(0, Math.min(1, props.value))))

        return (
                <div class={cn('relative grid place-items-center', props.class)} style={`width: ${size()}px; height: ${size()}px`}>
                        <svg width={size()} height={size()} class="-rotate-90">
                                <circle
                                        cx={size() / 2}
                                        cy={size() / 2}
                                        r={r()}
                                        fill="none"
                                        stroke-width={stroke()}
                                        class={props.trackClass ?? 'text-white/10'}
                                        stroke="currentColor"
                                />
                                <circle
                                        cx={size() / 2}
                                        cy={size() / 2}
                                        r={r()}
                                        fill="none"
                                        stroke-width={stroke()}
                                        stroke-linecap="round"
                                        class={props.valueClass ?? 'text-primary'}
                                        stroke="currentColor"
                                        stroke-dasharray={String(c())}
                                        stroke-dashoffset={offset()}
                                        style="transition: stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1)"
                                />
                        </svg>
                        <div class="absolute inset-0 grid place-items-center">{props.children}</div>
                </div>
        )
}
