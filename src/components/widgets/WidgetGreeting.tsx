import { createMemo } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { app } from '@/state/store.solid'
import { Flame } from '@/components/icons'

function greeting() {
        const h = new Date().getHours()
        if (h < 12) return 'Good morning'
        if (h < 17) return 'Good afternoon'
        return 'Good evening'
}

export default function WidgetGreeting(): JSX.Element {
        const firstName = createMemo(() => app.profile.name.trim().split(/\s+/)[0] || 'Scholar')
        const dateLine = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

        return (
                <div class="flex items-center justify-between h-full px-1">
                        <div class="min-w-0">
                                <p class="text-2xl font-light tracking-tight text-balance truncate">
                                        {greeting()}, <span class="font-medium">{firstName()}</span>
                                </p>
                                <p class="text-sm text-muted-foreground/90 mt-1">
                                        {dateLine} · <span class="text-foreground/60">Let's make today count.</span>
                                </p>
                        </div>
                        <div class="hidden lg:flex shrink-0 items-center gap-2 rounded-full bg-primary/10 ring-1 ring-white/[0.06] px-4 py-2">
                                <Flame class="size-4 text-primary" aria-hidden="true" />
                                <span class="text-sm font-medium text-primary tabular">{app.streak} day streak</span>
                        </div>
                </div>
        )
}
