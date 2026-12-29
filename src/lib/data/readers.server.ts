import type { RequestEvent } from '@sveltejs/kit';
import { listGroups, listReportExpenses } from '#lib/features/expenses/expenses.server.js';
import { addDueRecurring, billsDueCheck } from '#lib/features/expenses/recurring.server.js';
import { monthRange } from '#lib/features/expenses/report.js';
import { hasAnyPost, listFeed } from '#lib/features/feed/feed.server.js';
import { getHousehold } from '#lib/features/household/household.server.js';
import { listActiveLists } from '#lib/features/lists/lists.server.js';
import { listNotes } from '#lib/features/notes/notes.server.js';
import { listNotifications } from '#lib/features/notifications/notifications.server.js';
import { gridRange } from '#lib/features/plans/calendar.js';
import {
	listPlansBetween,
	listUpcomingPlans,
	plansYoureIn
} from '#lib/features/plans/plans.server.js';
import { picnicDay } from '#lib/features/binchicken/binchicken.server.js';
import { listFriends } from '#lib/features/friends/friends.server.js';
import { goalsForToday, homeGoals } from '#lib/features/goals/goals.server.js';
import { letterboxCard } from '#lib/features/letterbox/letterbox.server.js';
import { baoyuCard } from '#lib/features/mahjong/card.server.js';
import { getScores } from '#lib/features/points/points.server.js';
import { countPlannedDinners } from '#lib/features/recipes/dinner-shopping.server.js';
import { listDinnersBetween } from '#lib/features/recipes/dinners.server.js';
import { listOpenTasks, listTasksComingUp } from '#lib/features/tasks/tasks.server.js';
import { allDone, START_COOKIE, startSteps } from '#lib/features/today/getting-started.js';
import { rememberStarted } from '#lib/features/today/start.server.js';
import { todayISO } from '#lib/time.js';
import { monthOfKey, pageOfKey, type DataKey, type FixedKey } from './domains.js';
import { readPage } from './pages.server.js';

/**
 * The server side of each piece of data (domains.ts), as /data sends them. One request can ask
 * for several; they run in parallel and share what they have in common (`shared`), so asking
 * for Today and Money together reads the money groups once.
 */

type Event = Pick<RequestEvent, 'locals' | 'cookies'>;

const sharedWork = new WeakMap<App.Locals, Map<string, Promise<unknown>>>();

/** Runs `work` once per request for a name, however many readers ask. */
function shared<T>(event: Event, name: string, work: () => Promise<T>): Promise<T> {
	let jobs = sharedWork.get(event.locals);
	if (!jobs) sharedWork.set(event.locals, (jobs = new Map()));
	let job = jobs.get(name) as Promise<T> | undefined;
	if (!job) jobs.set(name, (job = work()));
	return job;
}

const groups = (event: Event) =>
	shared(event, 'groups', async () => {
		// Bills that have come due go in first, once a day from this phone.
		if (billsDueCheck(event.cookies)) await addDueRecurring(event.locals);
		return listGroups(event.locals);
	});

const upcoming = (event: Event) =>
	shared(event, 'upcoming', () => listUpcomingPlans(event.locals, 21));

const weekTasks = (event: Event) =>
	shared(event, 'weekTasks', () => listTasksComingUp(event.locals));

// Letterbox's card and Baoyu's both show which friends have played.
const friends = (event: Event) => shared(event, 'friends', () => listFriends(event.locals));

/** An extra: Today and Home do without it, rather than not open, if it can't be read. */
async function orNull<T>(name: string, reading: Promise<T>): Promise<T | null> {
	try {
		return await reading;
	} catch (problem) {
		console.error(`[data] ${name}, done without:`, problem);
		return null;
	}
}

const FIXED = {
	'tasks:week': weekTasks,
	'tasks:open': (event) => listOpenTasks(event.locals),
	'tasks:dinners': (event) => countPlannedDinners(event.locals, todayISO()),
	'lists:active': (event) => listActiveLists(event.locals),
	'plans:upcoming': upcoming,
	scores: (event) => getScores(event.locals),
	'money:groups': groups,
	'money:personal': async (event) => {
		const mine = (await groups(event)).find((group) => group.personal);
		if (!mine) return null;
		const month = monthRange(todayISO());
		const spent = await listReportExpenses(event.locals, mine.id, month.from, month.to);
		return { id: mine.id, monthCents: spent.reduce((sum, e) => sum + e.amountCents, 0) };
	},
	feed: (event) => listFeed(event.locals),
	notes: (event) => listNotes(event.locals),
	notifications: (event) => listNotifications(event.locals, 6),
	// Only a new home's getting-started card needs these; once it's done (or dismissed) a cookie
	// keeps it gone without asking the database.
	start: async (event) => {
		if (event.cookies.get(START_COOKIE)) return null;
		const [{ household }, tasks, plans, posted] = await Promise.all([
			getHousehold(event.locals),
			weekTasks(event),
			upcoming(event),
			hasAnyPost(event.locals)
		]);
		const steps = startSteps({
			members: household.members.length,
			tasks: tasks.length,
			plans: plansYoureIn(plans).length,
			posts: posted ? 1 : 0
		});
		if (!allDone(steps)) return steps;
		try {
			rememberStarted(event.cookies);
		} catch {
			// Too late to set it: the next load tries again.
		}
		return null;
	},
	letterbox: (event) => orNull('letterbox', letterboxCard(event.locals, friends(event))),
	baoyu: (event) => orNull('baoyu', baoyuCard(event.locals, friends(event))),
	binchicken: (event) => orNull('binchicken', picnicDay(event.locals)),
	'goals:mine': (event) => goalsForToday(event.locals, event.cookies),
	'goals:home': (event) => homeGoals(event.locals)
} satisfies Record<FixedKey, (event: Event) => Promise<unknown>>;

/** Reads one piece of data. */
export async function readData(event: Event & { url: URL }, key: DataKey): Promise<unknown> {
	const page = pageOfKey(key);
	if (page)
		return readPage(event, page.name, page.params, new URL(page.path + page.search, event.url));
	const month = monthOfKey(key);
	if (month) {
		const { from, until } = gridRange(month);
		const [plans, dinners] = await Promise.all([
			listPlansBetween(event.locals, from, until),
			listDinnersBetween(event.locals, from, until)
		]);
		return { plans, dinners };
	}
	return FIXED[key as FixedKey](event);
}

/** What each FIXED reader returns, for the screens built from them. */
export type DataValue<K extends DataKey> = K extends FixedKey
	? Awaited<ReturnType<(typeof FIXED)[K]>>
	: K extends `${string}:page:${string}`
		? unknown
		: {
				plans: Awaited<ReturnType<typeof listPlansBetween>>;
				dinners: Awaited<ReturnType<typeof listDinnersBetween>>;
			};
