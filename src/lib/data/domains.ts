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
	start: 'start',
	/** Today's Letterbox card: your game's state, streak and who's played (null when it's off). */
	letterbox: 'letterbox',
	/** Today's Baoyu card: your game's state, today's treasure once turned, and who's played. */
	baoyu: 'mahjong',
	/** Today's picnic in Bin Chicken: your goes and how everyone at home is going. */
	binchicken: 'binchicken',
	/** Your goals for the year, and whether you've said no to setting one. */
	'goals:mine': 'goals',
	/** Goals the people at home have chosen to share. */
	'goals:home': 'goals'
} as const;

export type FixedKey = keyof typeof PIECES;

/**
 * Every other page's data, one piece per page (its loader is the `_read` in the route's
 * +page.server.ts or +layout.server.ts, listed in pages.server.ts), with the domains it shows:
 * a save in any of them makes it stale. `search: true` for a page whose data depends on its
 * address's query (?period=, ?date=), so each query is its own piece.
 */
export const PAGES = {
	list: { route: '/lists/[id]', domains: ['lists'] },
	listsPast: { route: '/lists/past', domains: ['lists'] },
	listsDinners: { route: '/lists/dinners', domains: ['tasks', 'recipes', 'lists'] },
	task: { route: '/lists/tasks/[id]', domains: ['tasks'] },
	taskEdit: { route: '/lists/tasks/[id]/edit', domains: ['tasks'] },
	taskNew: { route: '/lists/tasks/new', domains: ['tasks', 'recipes'], search: true },
	tasksPast: { route: '/lists/tasks/past', domains: ['tasks'] },
	dinner: { route: '/dinner', domains: ['recipes', 'tasks'] },
	recipe: { route: '/dinner/[id]', domains: ['recipes', 'tasks'] },
	recipeEdit: { route: '/dinner/[id]/edit', domains: ['recipes'] },
	cook: { route: '/dinner/cook/[taskId]', domains: ['tasks', 'recipes'] },
	post: { route: '/feed/[id]', domains: ['feed'], search: true },
	postNew: { route: '/feed/new', domains: ['feed'] },
	note: { route: '/home/notes/[id]', domains: ['notes'] },
	noteView: { route: '/home/notes/[id]/view', domains: ['notes'] },
	homeSettings: { route: '/home/settings', domains: ['household'] },
	sitter: { route: '/home/sitter', domains: ['household'] },
	groupLayout: { route: '/money/[groupId]', domains: ['money'] },
	group: { route: '/money/[groupId]', domains: ['money'] },
	expense: { route: '/money/[groupId]/expenses/[expenseId]', domains: ['money'] },
	expenseNew: { route: '/money/[groupId]/expenses/new', domains: ['money'] },
	bill: { route: '/money/[groupId]/recurring/[billId]', domains: ['money'] },
	reports: { route: '/money/[groupId]/reports', domains: ['money'], search: true },
	settle: { route: '/money/[groupId]/settle', domains: ['money'] },
	settlement: { route: '/money/[groupId]/settlements/[settlementId]', domains: ['money'] },
	work: { route: '/money/work', domains: ['money'], search: true },
	notificationsPage: { route: '/notifications', domains: ['notifications'] },
	person: { route: '/people/[id]', domains: ['people'] },
	plan: { route: '/plans/[id]', domains: ['plans', 'people'] },
	planEdit: { route: '/plans/[id]/edit', domains: ['plans'] },
	planImport: { route: '/plans/import', domains: ['plans'] },
	planNew: { route: '/plans/new', domains: ['plans', 'people'], search: true },
	goal: { route: '/goal', domains: ['goals'], search: true },
	goalNew: { route: '/goal/new', domains: ['goals'] },
	goalEdit: { route: '/goal/edit', domains: ['goals'], search: true },
	goalGear: { route: '/goal/gear', domains: ['goals'], search: true },
	goalMeasure: { route: '/goal/measure', domains: ['goals'], search: true },
	goalUpdate: { route: '/goal/update', domains: ['goals'] },
	goalPot: { route: '/goal/pot/[id]', domains: ['goals'] },
	points: { route: '/points', domains: ['scores'] },
	letterbox: { route: '/games/letterbox', domains: ['letterbox', 'people'] },
	letterboxStats: { route: '/games/letterbox/stats', domains: ['letterbox'] },
	binChicken: { route: '/games/bin-chicken', domains: ['binchicken', 'people'] },
	/** A friend's picnic, from their challenge postcard. */
	binChickenChallenge: { route: '/games/bin-chicken/[postcard]', domains: ['binchicken', 'feed'] },
	mahjong: { route: '/games/baoyu', domains: ['mahjong', 'people'] },
	mahjongCabinet: { route: '/games/baoyu/cabinet', domains: ['mahjong'] },
	mahjongTreasure: { route: '/games/baoyu/cabinet/[id]', domains: ['mahjong'] },
	postcard: { route: '/postcards/[id]', domains: ['feed', 'people'] },
	postcardNew: { route: '/postcards/new', domains: ['people'], search: true },
	profile: { route: '/profile', domains: ['people', 'feed'] },
	profileOther: { route: '/profile/[id]', domains: ['people'], search: true },
	profileDetails: { route: '/profile/details', domains: ['household', 'people'] },
	profileEdit: { route: '/profile/edit', domains: ['people'] },
	profileManage: { route: '/profile/manage', domains: ['people'] }
} as const satisfies Record<
	string,
	{ route: string; domains: readonly string[]; search?: boolean }
>;

export type PageName = keyof typeof PAGES;
/** A page's piece: "<its first domain>:page:<name>:<path and query>". */
export type PageKey = `${string}:page:${string}`;
/** A month of plans and dinners for the calendar: "plans:month:2026-11". */
export type MonthKey = `plans:month:${string}`;
export type DataKey = FixedKey | MonthKey | PageKey;

/** What a save or a change message makes stale: the part of the key before the first colon. */
export type Domain = (typeof PIECES)[FixedKey] | 'recipes' | 'people' | 'household';

export const domainOf = (key: string): string => key.split(':')[0];

export const monthKey = (month: string): MonthKey => `plans:month:${month}`;
export const monthOfKey = (key: string): string | null =>
	/^plans:month:(\d{4}-\d{2})$/.exec(key)?.[1] ?? null;

export function isDataKey(key: string): key is DataKey {
	return Object.hasOwn(PIECES, key) || monthOfKey(key) !== null || pageOfKey(key) !== null;
}

/** The address a page's piece is for: its route with the params filled in, and the query if it counts. */
export function pageKey(name: PageName, params: Record<string, string>, search: string): PageKey {
	const page = PAGES[name] as { route: string; domains: readonly string[]; search?: boolean };
	const path = page.route.replace(/\[(\w+)\]/g, (_, param: string) =>
		encodeURIComponent(params[param] ?? '')
	);
	return `${page.domains[0]}:page:${name}:${path}${page.search ? sameSpelling(search) : ''}`;
}

/** One spelling for a query (a space is "+" from the server, "%20" in the browser), and no "?" alone. */
function sameSpelling(search: string) {
	const query = new URLSearchParams(search).toString();
	return query ? `?${query}` : '';
}

/** A page's piece taken apart: which page, its params (matched from its route) and its address. */
export function pageOfKey(
	key: string
): { name: PageName; params: Record<string, string>; path: string; search: string } | null {
	const match = /^\w+:page:(\w+):(\/[^?]*)(\?.*)?$/.exec(key);
	if (!match || !Object.hasOwn(PAGES, match[1])) return null;
	const name = match[1] as PageName;
	const page = PAGES[name] as { route: string; domains: readonly string[]; search?: boolean };
	if (!key.startsWith(`${page.domains[0]}:`)) return null;
	const names: string[] = [];
	const pattern = new RegExp(
		`^${page.route.replace(/\[(\w+)\]/g, (_, param: string) => (names.push(param), '([^/]+)'))}$`
	);
	const found = pattern.exec(match[2]);
	if (!found) return null;
	const params = Object.fromEntries(
		names.map((param, index) => [param, decodeURIComponent(found[index + 1])])
	);
	return { name, params, path: match[2], search: page.search ? (match[3] ?? '') : '' };
}

/**
 * Pages with a fixed address that a page with a param would also match (/lists/past is not the
 * list "past"): SvelteKit picks the fixed one, and so does `pageKeysFor`.
 */
const FIXED_PATHS = new Set([
	'/dinner/new',
	'/feed/new',
	'/home/notes/new',
	'/lists/dinners',
	'/lists/past',
	'/lists/tasks',
	'/lists/tasks/new',
	'/lists/tasks/past',
	'/money/new',
	'/money/personal',
	'/money/work',
	'/plans/import',
	'/plans/new',
	'/postcards/new',
	'/profile/details',
	'/profile/edit',
	'/profile/manage',
	'/profile/preferences',
	'/profile/public'
]);

/** The page pieces drawn at an address: its page's, and its layout's (a money group). */
export function pageKeysFor(url: URL): PageKey[] {
	const path = url.pathname.replace(/(.)\/$/, '$1');
	const fixed = FIXED_PATHS.has(path);
	const keys: PageKey[] = [];
	for (const [name, page] of Object.entries(PAGES) as [
		PageName,
		{ route: string; search?: boolean }
	][]) {
		const names: string[] = [];
		const pattern = new RegExp(
			`^${page.route.replace(/\[(\w+)\]/g, (_, param: string) => (names.push(param), '([^/]+)'))}$`
		);
		const found = pattern.exec(path);
		if (!found || (fixed && names.length)) continue;
		const params = Object.fromEntries(
			names.map((param, index) => [param, decodeURIComponent(found[index + 1])])
		);
		keys.push(pageKey(name, params, url.search));
	}
	return keys;
}

/** Every domain a piece shows: a save in any of them makes it stale. */
export function domainsOf(key: string): readonly string[] {
	const page = pageOfKey(key);
	if (page) return PAGES[page.name].domains;
	// A calendar month shows dinners and workouts too, which are tasks.
	if (monthOfKey(key)) return ['plans', 'tasks'];
	return [domainOf(key)];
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
	letterbox: 60_000,
	mahjong: 30_000,
	binchicken: 30_000,
	goals: 60_000,
	start: 10 * 60_000,
	recipes: 10 * 60_000,
	people: 5 * 60_000,
	household: 10 * 60_000
};

export const freshFor = (key: string) => FRESH_MS[domainOf(key)] ?? 60_000;

/**
 * Which domains a save changes, from the form action's address. Unknown addresses change
 * everything (safe, just slower). Pages outside the data layer (a plan's own page, a profile)
 * also reload their own data, as SvelteKit does after any form.
 */
const TOUCHES: [RegExp, Domain[]][] = [
	// A dinner cooked or a workout ticked can count towards a goal.
	[/^\/lists\/tasks|^\/dinner/, ['tasks', 'scores', 'plans', 'start', 'recipes', 'goals']],
	[/^\/lists/, ['lists', 'tasks', 'recipes']],
	[/^\/plans/, ['plans', 'start', 'feed']],
	[/^\/money/, ['money']],
	[/^\/feed|^\/postcards/, ['feed', 'start', 'plans', 'people']],
	[/^\/home\/notes/, ['notes']],
	[/^\/notifications/, ['notifications']],
	[/^\/points/, ['scores']],
	// Letting one go takes its old nudges with it, and what it needs can go on a list.
	[/^\/goal\/gear/, ['goals', 'lists']],
	[/^\/goal/, ['goals', 'notifications']],
	[/^\/games\/baoyu/, ['mahjong']],
	[/^\/games\/bin-chicken/, ['binchicken', 'feed']],
	[/^\/games/, ['letterbox', 'feed']]
];

export function domainsTouchedBy(action: URL | string | null | undefined): Domain[] | 'all' {
	if (!action) return 'all';
	const path = typeof action === 'string' ? new URL(action, 'https://x').pathname : action.pathname;
	// Today's own forms (tick a chore, react) post to "/" with ?/action names.
	if (path === '/') return ['tasks', 'scores', 'feed', 'lists', 'start', 'goals'];
	for (const [pattern, domains] of TOUCHES) if (pattern.test(path)) return domains;
	return 'all';
}
