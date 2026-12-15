// WIDGET_REGISTRY — the dashboard tile catalog. Type → display title (the
// Playground picker lists it) + the Solid component that renders the tile
// (BentoGrid mounts it through the WidgetContent dispatcher, mirroring the
// legacy `render: () => <WidgetX />` registry).
import type { Component } from 'solid-js'
import WidgetGreeting from './WidgetGreeting'
import WidgetStreak from './WidgetStreak'
import WidgetNextClass from './WidgetNextClass'
import WidgetDailyGoal from './WidgetDailyGoal'
import WidgetSubjectRings from './WidgetSubjectRings'
import WidgetTestDue from './WidgetTestDue'
import WidgetQuickNotes from './WidgetQuickNotes'
import WidgetMomentum from './WidgetMomentum'
import WidgetRecentActivity from './WidgetRecentActivity'
import WidgetPersonalBest from './WidgetPersonalBest'
import WidgetLiveStatus from './WidgetLiveStatus'
import WidgetCustomCountdown from './WidgetCustomCountdown'
import WidgetFocusTimer from './WidgetFocusTimer'
import WidgetHeatmap from './WidgetHeatmap'
import WidgetKpiRow from './WidgetKpiRow'
import WidgetHeroChart from './WidgetHeroChart'
import WidgetRadialGauge from './WidgetRadialGauge'
import WidgetAiInsight from './WidgetAiInsight'
import WidgetUsageBars from './WidgetUsageBars'
import WidgetActiveDays from './WidgetActiveDays'
import WidgetExamDetails from './WidgetExamDetails'
import WidgetAccuracyTrend from './WidgetAccuracyTrend'
import WidgetHtml from './WidgetHtml'

export interface WidgetDef {
        title: string
        // Bare Component keeps zero-prop compiled widgets and the shared
        // template renderer (whose type prop is optional — the dispatcher
        // always forwards it) mutually assignable without index-signature
        // friction from compiled prop types.
        component: Component
}

export const WIDGET_REGISTRY: Record<string, WidgetDef> = {
        greeting: { title: 'Greeting & Date', component: WidgetGreeting },
        streak: { title: 'Streak Tracker', component: WidgetStreak },
        nextClass: { title: 'Next Class', component: WidgetNextClass },
        dailyGoal: { title: 'Daily Goal', component: WidgetDailyGoal },
        subjectRings: { title: 'Subject Progress', component: WidgetSubjectRings },
        testDue: { title: 'Tests Due', component: WidgetTestDue },
        quickNotes: { title: 'Quick Notes', component: WidgetQuickNotes },
        momentum: { title: 'Momentum — you vs last week', component: WidgetMomentum },
        recentActivity: { title: 'Recent Activity', component: WidgetRecentActivity },
        personalBest: { title: 'Personal Best', component: WidgetPersonalBest },
        liveStatus: { title: 'Live Status', component: WidgetLiveStatus },
        customCountdown: { title: 'Custom Countdown', component: WidgetCustomCountdown },
        focusTimer: { title: 'Focus Timer', component: WidgetFocusTimer },
        heatmap: { title: 'Study Consistency', component: WidgetHeatmap },
        kpiRow: { title: 'KPI Band — period deltas', component: WidgetKpiRow },
        heroChart: { title: 'Hero Chart — study time', component: WidgetHeroChart },
        radialGauge: { title: 'Monthly Goal Gauge', component: WidgetRadialGauge },
        aiInsight: { title: 'AI Insights', component: WidgetAiInsight },
        usageBars: { title: 'Goal Usage — 30 days', component: WidgetUsageBars },
        activeDays: { title: 'Active Days Waveform', component: WidgetActiveDays },
        examDetails: { title: 'Exam Day Details', component: WidgetExamDetails },
        accuracyTrend: { title: 'Accuracy Trend — last 8 tests', component: WidgetAccuracyTrend },
        // HTML template widgets (master-spec §8) — one shared renderer, the
        // template package is resolved per-type at render time through
        // platform/widgets/html-packages. The registry entry exists so the
        // Customize/Playground pickers and the lifecycle states treat them
        // exactly like compiled widgets.
        quoteCard: { title: 'Quote Card — template', component: WidgetHtml },
        examCountdown: { title: 'Exam Countdown — template', component: WidgetHtml },
        studyTip: { title: 'Study Tip — template', component: WidgetHtml },
}
