import { browser } from '$app/env';
import { invalidate } from '$app/navigation';
import type { LoadEvent } from '@sveltejs/kit';
import * as devalue from 'devalue';
import { monthFromParam } from '#lib/features/plans/calendar.js';
import { LIVE_DATA } from '#lib/live-data.js';
import type { ScreenData, ScreenName } from '#lib/screens/index.server.js';
import { todayISO } from '#lib/time.js';
import { remember } from './kept.svelte.js';

/**
 * How the tabs load, so moving between them never waits on the server.
 *
 * Each tab's data comes from /screen/<name> (src/routes/(app)/screen, src/lib/screens), fetched
 * by the tab's +page.ts with `screen(event, name)`, never by a +page.server.ts load. That's the
 * point: SvelteKit can't start moving to a page until every server load for it has answered,
 * so a tab with a server load waited a full trip to the server on every tap, copy or no copy.
 * A +page.ts runs on the phone and can answer at once:
 *
 *   - Back to a screen this phone has shown (or fetched ahead, `warmScreens`): straight away,
 *     with the last copy. The fresh data streams in and updates it in place (kept.svelte.ts,
 *     Reveal.svelte, motion.ts).
 *   - A first visit: waits up to FIRST_VISIT_MS for the data, so it usually arrives whole; after
 *     that it shows placeholders where the screen can be drawn without its data (`guess`), or
 *     keeps waiting where it can't. Plans guesses list or month from how this phone last saw it.
 *   - Opening the app or a refresh, on the server: everything, so the first thing you see is the
 *     real screen. SvelteKit puts the answer in the page, so the phone doesn't fetch it again.
 *
 * Copies live in memory, for this session only. Underneath, the service worker keeps each
 * screen too and answers /screen/… itself while its copy is fresh (src/lib/saved-data.ts), so
 * going back to a tab a moment later sends nothing at all.
 */

/** How long a first visit waits for its data before showing placeholders. */
export const FIRST_VISIT_MS = 150;

type Data<N extends ScreenName> = ScreenData<N>;

/** A screen's data with its streaming parts as the value or the promise of it. */
type Streamed<D, S extends PropertyKey> = D extends unknown
	? { [K in keyof D]: K extends S ? D[K] | Promise<D[K]> : D[K] }
	: never;

interface Spec<N extends ScreenName, S extends keyof Data<N>> {
	/**
	 * The parts that can arrive after the screen is up, each with the key the page keeps it under
	 * (its kept() call), so a copy fetched ahead is found there.
	 */
	streams: { [K in S]: string | ((data: Data<N>) => string) };
	/** Worked out on the phone each time rather than kept: today's date, the time. */
	fresh?: () => Partial<Data<N>>;
	/** What's needed to draw the screen before its data (placeholders), or null to wait for it. */
	guess?: (url: URL) => Omit<Data<N>, S> | null;
	/** Other things that reload it, for invalidate() (Today's minute-by-minute refresh). */
	depends?: `${string}:${string}`[];
}

const spec = <N extends ScreenName, S extends keyof Data<N>>(_name: N, value: Spec<N, S>) => value;

const today = () => ({ today: todayISO() });

/** Every screen, with its kept keys: these must match the pages' kept() calls. */
export const SPECS = {
	today: spec('today', {
		streams: { screen: 'today' },
		fresh: today,
		guess: () => today(),
		depends: [LIVE_DATA]
	}),
	feed: spec('feed', { streams: { feed: 'today-feed' }, guess: () => ({}), depends: [LIVE_DATA] }),
	plans: spec('plans', {
		streams: {
			list: 'plans',
			entries: (data) => (data.view === 'calendar' ? `plans-${data.month}` : '')
		},
		fresh: () => ({ today: todayISO(), now: new Date().toISOString() }),
		// Drawn straight away even on a first visit: a month's grid needs no data, and the bare
		// tab opens the way this phone last saw it (`lastPlansView`), list if never. A wrong guess
		// is put right as the data lands (see `screen`).
		guess: (url) => {
			const asked = url.searchParams.get('view');
			const view =
				asked === 'calendar' || asked === 'list'
					? asked
					: url.searchParams.has('month')
						? 'calendar'
						: lastPlansView();
			const base = { today: todayISO(), now: new Date().toISOString() };
			type Outline = Omit<Data<'plans'>, 'list' | 'entries'>;
			if (view === 'list') return { view, ...base } as Outline;
			const month = monthFromParam(url.searchParams.get('month'), base.today);
			return { view, month, ...base } as Outline;
		}
	}),
	lists: spec('lists', { streams: { screen: 'lists' }, fresh: today, guess: () => today() }),
	tasks: spec('tasks', { streams: { screen: 'tasks' }, fresh: today, guess: () => today() }),
	money: spec('money', { streams: { screen: 'money' }, guess: () => ({}) }),
	home: spec('home', { streams: { screen: 'home' }, guess: () => ({}) })
};

const PLANS_VIEW_KEY = 'hb-plans-view';

/** List or month: how this phone last saw Plans (the server's cookie can't be read here). */
function lastPlansView(): 'list' | 'calendar' {
	try {
		return localStorage.getItem(PLANS_VIEW_KEY) === 'calendar' ? 'calendar' : 'list';
	} catch {
		return 'list';
	}
}

/** The last whole answer for each screen (and its query), on this phone. */
const last: Record<string, unknown> = Object.create(null);

const keyOf = (name: ScreenName, search: string) => `${name}${search}`;

async function fetchScreen<N extends ScreenName>(
	fetcher: typeof fetch,
	name: N,
	search: string
): Promise<Data<N>> {
	const response = await fetcher(`/screen/${name}${search}`, {
		headers: { accept: 'application/json' }
	});
	// Sent to sign in: the session has gone. The whole app starts again from there.
	if (response.redirected && browser) {
		location.assign(response.url);
		throw new Error('Signed out');
	}
	if (!response.ok) throw new Error(`Couldn’t load ${name} (${response.status})`);
	return devalue.parse(await response.text()) as Data<N>;
}

/** Keeps a fresh answer: as the screen's last copy, and each streaming part for its page. */
function keep<N extends ScreenName>(name: N, search: string, data: Data<N>) {
	if (!browser) return;
	last[keyOf(name, search)] = data;
	if (name === 'plans') {
		try {
			localStorage.setItem(PLANS_VIEW_KEY, (data as Data<'plans'>).view);
		} catch {
			// Private mode, say: the guess is just list.
		}
	}
	const streams = SPECS[name].streams as Record<string, string | ((data: Data<N>) => string)>;
	for (const [field, key] of Object.entries(streams)) {
		if (!(field in (data as object))) continue;
		remember(typeof key === 'function' ? key(data) : key, (data as Record<string, unknown>)[field]);
	}
}

const wait = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

/** Everything but the streaming parts and the ones worked out each time, to compare two answers. */
function outline<N extends ScreenName>(name: N, data: Data<N>) {
	const skip = new Set([
		...Object.keys(SPECS[name].streams),
		...Object.keys((SPECS[name] as Spec<N, never>).fresh?.() ?? {})
	]);
	return JSON.stringify(
		Object.entries(data as object)
			.filter(([key]) => !skip.has(key))
			.sort(([a], [b]) => (a < b ? -1 : 1))
	);
}

/**
 * A tab's load (its +page.ts): `export const load = (event) => screen(event, 'lists');`
 */
export async function screen<N extends ScreenName>(
	event: LoadEvent,
	name: N
): Promise<Streamed<Data<N>, keyof (typeof SPECS)[N]['streams']>> {
	type Out = Streamed<Data<N>, keyof (typeof SPECS)[N]['streams']>;
	const options = SPECS[name] as unknown as Spec<N, keyof Data<N>>;
	event.depends(`screen:${name}`, ...(options.depends ?? []));
	const search = event.url.search;
	const arriving = fetchScreen(event.fetch, name, search);

	// The server (opening the app, a refresh): the whole screen, nothing streamed.
	if (!browser) return (await arriving) as Out;

	const shell = last[keyOf(name, search)] as Data<N> | undefined;
	const start = shell ?? options.guess?.(event.url) ?? null;
	arriving.then(
		(data) => {
			keep(name, search, data);
			// Started from a copy or a guess that doesn't match (Plans switched to the month on
			// another phone, say): load again, now from the fresh copy, so it's all of a piece.
			if (start && outline(name, start as Data<N>) !== outline(name, data))
				invalidate(`screen:${name}`);
		},
		() => {}
	);

	if (!shell) {
		// A first visit: a moment for it to arrive whole (it usually does, and on hydration it's
		// already in the page).
		const quick = await Promise.race([arriving.catch(() => null), wait(FIRST_VISIT_MS)]);
		if (quick) return quick as Out;
		if (!start) return (await arriving) as Out;
	}

	const out: Record<string, unknown> = { ...start, ...options.fresh?.() };
	for (const field of Object.keys(options.streams)) {
		if (shell && !(field in shell)) continue;
		const part = arriving.then((data) => (data as Record<string, unknown>)[field]);
		part.catch(() => {}); // the page shows a failure (kept.svelte.ts); don't report it twice
		out[field] = part;
	}
	return out as Out;
}

/**
 * Fetches tabs ahead, quietly, so even a tab's first visit opens at once. Only those this phone
 * has no copy of; one at a time, so it never competes with what you're doing.
 */
export async function warmScreens(names: ScreenName[]) {
	for (const name of names) {
		if (keyOf(name, '') in last) continue;
		try {
			keep(name, '', await fetchScreen(fetch, name, ''));
		} catch {
			return; // offline, or signed out: try again another time
		}
	}
}
