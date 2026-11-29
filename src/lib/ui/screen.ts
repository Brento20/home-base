import { browser } from '$app/env';
import { invalidate } from '$app/navigation';
import type { LoadEvent } from '@sveltejs/kit';
import { ensure, peek } from '#lib/data/client.js';
import { domainOf, type DataKey } from '#lib/data/domains.js';
import { LIVE_DATA } from '#lib/live-data.js';
import {
	monthFor,
	PLANS_VIEW_COOKIE,
	plansView,
	SCREENS,
	TAB_KEYS,
	type ScreenContext,
	type ScreenData,
	type ScreenName
} from '#lib/screens/compose.js';

/**
 * How the tabs load, so moving between them never waits on the server.
 *
 * Each tab is built from the app's shared data (src/lib/data: one copy of each piece, held by
 * TanStack Query) by its +page.ts: `export const load = (event) => screen(event, 'lists')`.
 * Never a +page.server.ts load: SvelteKit can't start moving to a page until every server load
 * for it has answered, and a +page.ts can answer at once:
 *
 *   - Every piece on the phone and fresh: straight away, nothing sent.
 *   - On the phone but stale: straight away from the copy; the pieces are fetched again behind
 *     it (one request) and, if they changed, the tab reloads from the new copy.
 *   - Changed by a save (marked stale by save.svelte.ts): the parts that come from those pieces
 *     arrive when the fresh copy does, so a tick stays ticked until the server agrees.
 *   - A piece the phone doesn't have: waits up to FIRST_VISIT_MS, then shows placeholders where
 *     the tab can be drawn without it (`guess`, compose.ts) while it arrives.
 *   - Opening the app or a refresh, on the server: everything, in one request SvelteKit puts in
 *     the page, so the phone doesn't fetch it again.
 */

/** How long a first visit waits for its data before showing placeholders. */
export const FIRST_VISIT_MS = 150;

/** A screen's data with its streaming parts as the value or the promise of it. */
type Streamed<D, S extends PropertyKey> = D extends unknown
	? { [K in keyof D]: K extends S ? D[K] | Promise<D[K]> : D[K] }
	: never;

/** The tabs that refresh themselves while open (live-refresh.ts). */
const LIVE: ScreenName[] = ['today', 'feed'];

/** The route the last tab load was for: saves on a tab reload just what they changed. */
let tabRoute: string | null = null;
export const onTab = (routeId: string | null) => routeId !== null && routeId === tabRoute;

function rememberedView(): string | null {
	try {
		return new RegExp(`(?:^|; )${PLANS_VIEW_COOKIE}=(\\w+)`).exec(document.cookie)?.[1] ?? null;
	} catch {
		return null;
	}
}

function rememberView(view: string) {
	try {
		document.cookie = `${PLANS_VIEW_COOKIE}=${view}; path=/; max-age=31536000; samesite=lax`;
	} catch {
		// Cookies off: Plans opens as a list.
	}
}

const wait = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

export async function screen<N extends ScreenName>(
	event: LoadEvent,
	name: N
): Promise<Streamed<ScreenData<N>, (typeof SCREENS)[N]['streams'][number]>> {
	type Out = Streamed<ScreenData<N>, (typeof SCREENS)[N]['streams'][number]>;
	const spec = SCREENS[name];
	const parent = (await event.parent()) as unknown as ScreenContext & { plansView?: string };
	const view = plansView(event.url, browser ? rememberedView() : parent.plansView);
	const month = monthFor(event.url);
	const keys = spec.keys(event.url, view, month);
	const compose = (pieces: Record<string, unknown>) =>
		spec.compose(pieces, parent, view, month) as ScreenData<N>;

	event.depends(
		`screen:${name}`,
		...new Set(keys.map((key) => `data:${domainOf(key)}` as const)),
		...(LIVE.includes(name) ? ([LIVE_DATA] as const) : [])
	);

	// The server (opening the app, a refresh): the whole screen, nothing streamed.
	if (!browser) return compose(await ensure(event.fetch, keys)) as Out;

	tabRoute = event.route.id;
	if (name === 'plans') rememberView(view);

	const copies = keys.map((key) => [key, peek(key)] as const);
	const have = copies.every(([, copy]) => copy);
	const changedBySave = copies.some(([, copy]) => copy?.changed);
	const shown = Object.fromEntries(copies.map(([key, copy]) => [key, copy?.value]));

	// All on the phone, none changed by a save: straight away. Stale ones are fetched behind it,
	// and if any came back different, the tab reloads (from the copy just saved, so at once).
	if (have && !changedBySave) {
		if (copies.some(([, copy]) => !copy?.fresh)) {
			ensure(event.fetch, keys).then(
				() => {
					// TanStack keeps an unchanged piece as the same object, so this is cheap.
					if (keys.some((key) => peek(key)?.value !== shown[key])) invalidate(`screen:${name}`);
				},
				() => {
					// Offline or stalled: the copy stands; the next visit tries again.
				}
			);
		}
		return compose(shown) as Out;
	}

	const arriving = ensure(event.fetch, keys).then(compose);

	// Something's missing: a moment for it to arrive whole (it usually does, and on hydration
	// it's already in the page).
	if (!have) {
		const quick = await Promise.race([arriving.catch(() => null), wait(FIRST_VISIT_MS)]);
		if (quick) return quick as Out;
	}

	// The outline from the copy (a save's change) or the guess; the data parts as they come.
	const start = have ? compose(shown) : spec.guess(event.url, view, month);
	const out: Record<string, unknown> = { ...start };
	// Plans streams only the part its view has.
	const streams = (spec.streams as readonly string[]).filter(
		(field) => name !== 'plans' || field === (view === 'list' ? 'list' : 'entries')
	);
	for (const field of streams) {
		const part = arriving.then((data) => (data as Record<string, unknown>)[field]);
		part.catch(() => {}); // the page shows a failure (kept.svelte.ts); don't report it twice
		out[field] = part;
	}
	return out as Out;
}

/**
 * Fetches every tab's data ahead, quietly, in one request, so even a tab's first visit opens at
 * once. Only pieces the phone doesn't already have fresh.
 */
export async function warmScreens() {
	const missing = TAB_KEYS.filter((key) => !peek(key)?.fresh);
	if (!missing.length) return;
	try {
		await ensure(fetch, missing as DataKey[]);
	} catch {
		// Offline, or signed out: try again another time.
	}
}
