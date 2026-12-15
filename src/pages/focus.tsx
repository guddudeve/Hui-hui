// ============================================================================
// /focus — thin route wrapper. The studio UI (timer hero, today strip, 7-day
// chart, session history) lives in the page component so the route stays
// lean — same shell pattern as the other rebuilt routes.
// ============================================================================
import type { JSX } from '@solidjs/web'
import FocusStudio from '@/features/focus'

export default function FocusPage(): JSX.Element {
	return (
		<>
			<h1 class="sr-only">Focus</h1>
			<FocusStudio />
		</>
	)
}
