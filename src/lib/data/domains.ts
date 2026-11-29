/**
 * The app's data, by domain rather than by screen. Each piece has one key, one server reader
 * (readers.server.ts) and one freshness rule; the phone keeps one copy of each (client.ts,
 * TanStack Query), and the tabs are built from them (src/lib/screens/compose.ts), so two tabs
 * that show the same tasks share one copy and one request.
 *
 * A key is a string, "<domain>" or "<domain>:<detail>" ("plans:month:2026-11"). Its domain (the
 * part before the first colon) is what saves invalidate: a task saved makes every "tasks…" key
 * stale, wherever it's shown.
 */

/** Every piece of data the tabs use, with what it holds. */
export const PIECES = {
	/** Open chores and dinners due within the week (overdue chores too): Today and Home. */
	'tasks:week': 'tasks',
	/** Every open task: the Tasks tab. */
	'tasks:open': 'tasks',
	/** Dinners planned for the coming days: the "Shop for dinners" row on Lists. */
	'tasks:dinners': 'tasks',
	/** Lists that aren't finished, with their items: Today (the first few) and Lists. */
	'lists:active': 'lists',
	/** The next plans from today (21, so the Plans list knows if there are more than a page). */
	'plans:upcoming': 'plans',
	/** Points this week and all time. */
	scores: 'scores',
	/** Money groups with balances (adds bills that have come due, once a day). */
	'money:groups': 'money',
	/** Your own spending group and this month's total, or null. */
	'money:personal': 'money',
	/** The newest few posts and postcards. */
	feed: 'feed',
	/** Notes about the home. */
	notes: 'notes',
	/** The newest notifications. */
	notifications: 'notifications',
	/** A new home's getting-started steps, or null once they're done. */
	start: 'start'
} as const;

export type FixedKey = keyof typeof PIECES;
/** A month of plans and dinners for the calendar: "plans:month:2026-11". */
export type MonthKey = `plans:month:${string}`;
export type DataKey = FixedKey | MonthKey;

/** What a save or a change message makes stale: the part of the key before the first colon. */
export type Domain = (typeof PIECES)[FixedKey];

export const domainOf = (key: string): string => key.split(':')[0];

export const monthKey = (month: string): MonthKey => `plans:month:${month}`;
export const monthOfKey = (key: string): string | null =>
	/^plans:month:(\d{4}-\d{2})$/.exec(key)?.[1] ?? null;

export function isDataKey(key: string): key is DataKey {
	return Object.hasOwn(PIECES, key) || monthOfKey(key) !== null;
}

/**
 * How long a copy is used without asking the server again, by domain. Short where two people
 * act on the same thing at once (a shopping list in the shop), longer where it changes rarely.
 * Past this a copy still shows at once; it's fetched again behind it.
 */
const FRESH_MS: Record<string, number> = {
	lists: 30_000,
	tasks: 60_000,
	feed: 60_000,
	notifications: 60_000,
	plans: 2 * 60_000,
	scores: 2 * 60_000,
	money: 2 * 60_000,
	notes: 10 * 60_000,
	start: 10 * 60_000
};

export const freshFor = (key: string) => FRESH_MS[domainOf(key)] ?? 60_000;

/**
 * Which domains a save changes, from the form action's address. Unknown addresses change
 * everything (safe, just slower). Pages outside the data layer (a plan's own page, a profile)
 * also reload their own data, as SvelteKit does after any form.
 */
const TOUCHES: [RegExp, Domain[]][] = [
	[/^\/lists\/tasks|^\/dinner/, ['tasks', 'scores', 'plans', 'start']],
	[/^\/lists/, ['lists', 'tasks']],
	[/^\/plans/, ['plans', 'start', 'feed']],
	[/^\/money/, ['money']],
	[/^\/feed|^\/postcards/, ['feed', 'start', 'plans']],
	[/^\/home\/notes/, ['notes']],
	[/^\/notifications/, ['notifications']],
	[/^\/points/, ['scores']]
];

export function domainsTouchedBy(action: URL | string | null | undefined): Domain[] | 'all' {
	if (!action) return 'all';
	const path = typeof action === 'string' ? new URL(action, 'https://x').pathname : action.pathname;
	// Today's own forms (tick a chore, react) post to "/" with ?/action names.
	if (path === '/') return ['tasks', 'scores', 'feed', 'lists', 'start'];
	for (const [pattern, domains] of TOUCHES) if (pattern.test(path)) return domains;
	return 'all';
}
