import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { listGroups } from '#lib/features/expenses/expenses.server.js';
import { settleNudge } from '#lib/features/expenses/nudge.js';
import { addDueRecurring, billsDueCheck } from '#lib/features/expenses/recurring.server.js';
import { background } from '#lib/server/background.js';
import { FEED_PAGE, hasAnyPost, listFeed } from '#lib/features/feed/feed.server.js';
import { listActiveLists } from '#lib/features/lists/lists.server.js';
import { listUpcomingPlans, pickComingUp, plansYoureIn } from '#lib/features/plans/plans.server.js';
import { getScores } from '#lib/features/points/points.server.js';
import { getHousehold } from '#lib/features/household/household.server.js';
import { listTasksComingUp } from '#lib/features/tasks/tasks.server.js';
import { mergeComingUp } from '#lib/features/today/coming-up.js';
import { allDone, START_COOKIE, startSteps } from '#lib/features/today/getting-started.js';
import { weekSummary } from '#lib/features/today/week.server.js';
import { todayISO } from '#lib/time.js';

/** Today, the first tab (src/routes/(app)/+page.svelte), as /screen/today sends it. */
export async function todayScreen({ locals, cookies }: RequestEvent) {
	// Bills that have come due go in, once a day from this phone, after the page has gone (the
	// balance catches up on the next refresh). Never on the way to drawing Today.
	if (billsDueCheck(cookies)) background('adding due bills', addDueRecurring(locals));

	const starting = !cookies.get(START_COOKIE);
	const screen = await (async () => {
		const [allPlans, tasks, lists, scores, groups, posted, { household, me }] = await Promise.all([
			listUpcomingPlans(locals, 20),
			listTasksComingUp(locals),
			listActiveLists(locals),
			getScores(locals),
			// For the line under the date: who owes whom.
			listGroups(locals),
			// Only a new home's getting-started card needs to know.
			starting ? hasAnyPost(locals) : true,
			// Read with the profile (hooks.server.ts), so this costs nothing. Not parent(): that
			// would rerun the shared layout on the server with every minute's refresh.
			getHousehold(locals)
		]);
		// Invites you've said no to stay in Plans, but not on Today or in the line under the date.
		const plans = plansYoureIn(allPlans);
		const week = weekSummary(locals, plans, tasks, groups, household.members);

		// First things for a new home, from what's already loaded. Once they're done (or the
		// card's dismissed) a cookie keeps it gone, even if the home later empties out.
		let start = starting
			? startSteps({
					members: household.members.length,
					tasks: tasks.length,
					plans: plans.length,
					posts: posted ? 1 : 0
				})
			: null;
		if (start && allDone(start)) {
			// Too late once the answer has started; the next load tries again.
			try {
				rememberStarted(cookies);
			} catch {
				// Headers already sent.
			}
			start = null;
		}

		return {
			start,
			week: { plain: week.plain, fingerprint: week.key },
			comingUp: mergeComingUp(pickComingUp(plans, 6), tasks),
			lists: lists.slice(0, 4),
			scores,
			// Settle-up nudge: only for someone who's chosen an amount (display preferences).
			nudge: settleNudge(groups, me.id, locals.display.settleNudge)
		};
	})();

	return { screen, today: todayISO() };
}

/**
 * Today's feed, on its own: it's below the fold, so it never holds the screen up. Just the
 * newest few; older ones load from /feed/older as you scroll.
 */
export async function feedScreen({ locals }: RequestEvent) {
	const page = await listFeed(locals);
	return { feed: { ...page, pageSize: FEED_PAGE } };
}

export function rememberStarted(cookies: Cookies) {
	cookies.set(START_COOKIE, '1', {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: 31_536_000
	});
}
