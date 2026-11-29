import type { RequestEvent } from '@sveltejs/kit';
import { listGroups, listReportExpenses } from '#lib/features/expenses/expenses.server.js';
import { monthRange } from '#lib/features/expenses/report.js';
import { addDueRecurring } from '#lib/features/expenses/recurring.server.js';
import { listActiveLists } from '#lib/features/lists/lists.server.js';
import { listNotes } from '#lib/features/notes/notes.server.js';
import { listNotifications } from '#lib/features/notifications/notifications.server.js';
import { gridRange, monthFromParam } from '#lib/features/plans/calendar.js';
import {
	listPlansBetween,
	listUpcomingPlansPage,
	PLANS_PAGE
} from '#lib/features/plans/plans.server.js';
import { getScores } from '#lib/features/points/points.server.js';
import { countPlannedDinners } from '#lib/features/recipes/dinner-shopping.server.js';
import { listDinnersBetween } from '#lib/features/recipes/dinners.server.js';
import { listOpenTasks, listTasksComingUp } from '#lib/features/tasks/tasks.server.js';
import { todayISO } from '#lib/time.js';

/**
 * Plans, Lists, Tasks, Money and Home, as /screen/<name> sends them (src/lib/ui/screen.ts says
 * how the tabs use them). Today is in today.server.ts.
 */

/** Which way you last looked at Plans (list or month), so the Plans tab opens the same way. */
export const PLANS_VIEW_COOKIE = 'plans-view';

export async function plansScreen({ locals, url, cookies }: RequestEvent) {
	const today = todayISO();
	const asked = url.searchParams.get('view');
	if (asked === 'list' || asked === 'calendar') {
		// For the whole site: it's set by /screen/plans and read there.
		cookies.set(PLANS_VIEW_COOKIE, asked, {
			path: '/',
			maxAge: 60 * 60 * 24 * 365,
			httpOnly: true,
			sameSite: 'lax'
		});
	}
	const view =
		asked === 'calendar' || (!asked && cookies.get(PLANS_VIEW_COOKIE) === 'calendar')
			? 'calendar'
			: 'list';
	const now = new Date().toISOString();

	if (view === 'list') {
		// The first page; more load from /plans/later as the end of the list nears.
		const list = await listUpcomingPlansPage(locals, 0, PLANS_PAGE);
		return { view: 'list' as const, list, today, now };
	}

	const month = monthFromParam(url.searchParams.get('month'), today);
	const { from, until } = gridRange(month);
	const [plans, dinners] = await Promise.all([
		listPlansBetween(locals, from, until),
		listDinnersBetween(locals, from, until)
	]);
	return { view: 'calendar' as const, month, entries: { plans, dinners }, today, now };
}

export async function listsScreen({ locals }: RequestEvent) {
	// `dinners`: how many are planned this week, for the Shop for dinners row.
	const [lists, dinners] = await Promise.all([
		listActiveLists(locals),
		countPlannedDinners(locals, todayISO())
	]);
	return { screen: { lists, dinners }, today: todayISO() };
}

export async function tasksScreen({ locals }: RequestEvent) {
	return { screen: { tasks: await listOpenTasks(locals) }, today: todayISO() };
}

export async function moneyScreen({ locals }: RequestEvent) {
	// Bills that have come due go in first, so every balance includes them.
	await addDueRecurring(locals);
	const all = await listGroups(locals);
	// Your own spending (a group of one, only yours) has its own card: this month so far.
	const mine = all.find((group) => group.personal) ?? null;
	const month = monthRange(todayISO());
	const spent = mine ? await listReportExpenses(locals, mine.id, month.from, month.to) : [];
	return {
		screen: {
			groups: all.filter((group) => !group.personal),
			personal: mine
				? { id: mine.id, monthCents: spent.reduce((sum, e) => sum + e.amountCents, 0) }
				: null
		}
	};
}

export async function homeScreen({ locals }: RequestEvent) {
	const [notes, coming, scores, notifications] = await Promise.all([
		listNotes(locals),
		listTasksComingUp(locals, 7),
		getScores(locals),
		listNotifications(locals, 6)
	]);
	return {
		screen: {
			notes,
			// The newest few for the notification centre at the top; the rest are on /notifications.
			notifications,
			// Chores only: dinners have their own home in Plan dinner.
			chores: coming.filter((task) => !task.recipeId),
			scores
		}
	};
}
