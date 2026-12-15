// Shared live-achievements helper — merges the static seed definitions with
// real-time store stats so every surface (analytics badge gallery, profile
// badges) shows identical, honest progress.
//
// PORT-NOTE (Svelte 5 → Solid 2.0): the store mirror (`app`) used to be read
// inside a small runes class whose fields were `$derived`; here the fields
// are getters that read `app` at call time, so reads stay reactive wherever
// they happen (JSX, memo, effect). The call surface is unchanged —
// `const { list, earnedCount } = useLiveAchievements()` becomes
// `const live = useLiveAchievements()` + `live.list` / `live.earnedCount`.

import { app } from '@/state/store.solid'
import { appStore } from '@/state/store'
import type { Achievement } from '@/data/content/content-types'
import { collectStats, liveProgressFor, fmtUnlockDate, type LiveStats } from '@/domain/achievements'

export interface LiveAchievement extends Achievement {
	liveProgress: number // -1 when no live signal
	newlyUnlocked: boolean // unlocked this session via the live engine
}

export interface LiveAchievements {
	list: LiveAchievement[]
	earnedCount: number
	stats: LiveStats
}

class LiveAchievementsState implements LiveAchievements {
	get stats(): LiveStats {
		return collectStats({
			videoProgress: app.videoProgress,
			history: app.history,
			notes: app.notes,
			streak: app.streak,
			focusSessionsTotal: app.focusSessionsTotal,
			// Untracked getState() reads, exactly like the legacy useMemo body.
			hoursTotal: appStore.getState().totalHours(),
			subjectPct: appStore.getState().subjectProgress(),
			doubtsAsked: app.doubtsAsked,
			earlyBirdCount: app.earlyBirdCount,
			nightOwlCount: app.nightOwlCount,
		})
	}

	get list(): LiveAchievement[] {
		const stats = this.stats
		return app.achievements.map((a) => {
			const live = liveProgressFor(a.id, stats)
			const liveEarned = live >= 1
			const earned = a.earned || liveEarned || !!app.unlockedExtra[a.id]
			const progress = earned ? 1 : Math.max(a.progress, live >= 0 ? live : a.progress)
			const seedDate = a.earned ? a.earnedAt : null
			const liveDate = liveEarned ? fmtUnlockDate(app.unlockedExtra[a.id] ?? new Date().toISOString()) : null
			return {
				...a,
				earned,
				progress: Math.min(1, progress),
				earnedAt: earned ? (seedDate ?? liveDate ?? 'Today') : null,
				liveProgress: live,
				newlyUnlocked: !a.earned && liveEarned,
			}
		})
	}

	get earnedCount(): number {
		return this.list.filter((a) => a.earned).length
	}
}

export function useLiveAchievements(): LiveAchievements {
	return new LiveAchievementsState()
}
