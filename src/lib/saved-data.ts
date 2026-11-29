/**
 * How long the phone trusts data it already has, shared by the service worker (which keeps the
 * copies, src/service-worker/index.ts) and the pages (which hear when one is replaced,
 * src/lib/ui/saved-data.ts).
 *
 * The server answers in well under a second; a phone's connection can take several to carry
 * the answer back. So the fastest request is the one not made: a page's data (its __data.json),
 * a tab's screen (/screen/…) and older feed posts are kept on the phone, and
 *
 *   - under FRESH_MS old: used as is, nothing sent;
 *   - older, up to KEEP_MS: used straight away, and fetched again quietly behind it; if the
 *     fresh copy differs, the page showing it reloads from the new copy (no wait, it's saved);
 *   - older still, or never fetched: fetched as before, the saved copy as the offline fallback.
 *
 * Anything that changes data (a form, any POST) forgets every copy, as does pull to refresh and
 * signing out, so your own changes always show at once. Changes from the rest of the home show
 * within FRESH_MS, or straight away on pull to refresh.
 */

/** Saved data younger than this is used without asking the server. */
export const FRESH_MS = 2 * 60_000;
/** Saved data older than this isn't shown before the fresh copy (except offline). */
export const KEEP_MS = 24 * 60 * 60_000;
/** The header the service worker stamps a saved copy with: when it was saved (ms since epoch). */
export const SAVED_AT = 'x-hb-saved-at';

/** Which saved copy a request is for. */
export type SavedKind = 'data' | 'screen' | 'json';

/**
 * Whether a GET is one the service worker keeps (and of which kind): page data, a tab's screen,
 * or one of the JSON lists a page fetches as you scroll (older posts, later plans).
 */
export function savedKind(url: URL, accept: string | null): SavedKind | null {
	if (url.pathname.endsWith('/__data.json')) return 'data';
	if (url.pathname.startsWith('/screen/')) return 'screen';
	if (
		(url.pathname === '/feed/older' || url.pathname === '/plans/later') &&
		accept?.includes('application/json')
	)
		return 'json';
	return null;
}

/**
 * The key a copy is saved under. Page data drops SvelteKit's ?x-sveltekit-invalidated=, which
 * says which of the page's loads to run: the service worker always asks for all of them, so one
 * saved copy answers whichever the page wants (SvelteKit takes the extra as fresh data).
 */
export function savedKey(url: URL): string {
	const key = new URL(url);
	key.searchParams.delete('x-sveltekit-invalidated');
	key.hash = '';
	return key.href;
}

/** What to do with a saved copy this old (ms), or with none. */
export function savedUse(age: number | null): 'use' | 'use-and-refetch' | 'fetch' {
	if (age === null || !(age >= 0)) return 'fetch';
	if (age < FRESH_MS) return 'use';
	if (age < KEEP_MS) return 'use-and-refetch';
	return 'fetch';
}

/**
 * Page data worth keeping: SvelteKit sends an error or a redirect inside a 200 answer, and a
 * passing failure mustn't be saved and shown for minutes.
 */
export function keepableData(body: string): boolean {
	return !body.startsWith('{"type":"redirect"') && !body.includes('"type":"error"');
}

/**
 * The page a saved page-data URL belongs to ("/money/x/reports?period=week"), to tell whether
 * it's the one on screen. Null for screens and lists.
 */
export function pageOfData(url: URL): string | null {
	if (!url.pathname.endsWith('/__data.json')) return null;
	const path = url.pathname.slice(0, -'/__data.json'.length) || '/';
	const search = new URLSearchParams(url.search);
	for (const name of [...search.keys()]) if (name.startsWith('x-sveltekit-')) search.delete(name);
	const query = search.toString();
	return query ? `${path}?${query}` : path;
}

/** The screen a saved /screen/… URL is ("money"), or null. */
export function screenOf(url: URL): string | null {
	const match = /^\/screen\/([\w-]+)$/.exec(url.pathname);
	return match ? match[1] : null;
}
