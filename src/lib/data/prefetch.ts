import { ensure, peek } from './client.js';
import { pageKeysFor, pageOfKey, type PageKey } from './domains.js';

/**
 * Fetching ahead the pages you're likely to open next. Once a page has settled and the phone is
 * idle, the links on it (a list on Lists, a group on Money, a plan, a recipe) are read, and the
 * data for those not already on the phone is fetched in a few small requests, so tapping one
 * opens it at once instead of waiting a trip.
 *
 * Kept modest: only pages people browse into (no forms, no reports), the first links on the page
 * (closest to where you are), a few per request so no request asks the server for too much, and
 * nothing on a connection set to save data.
 */

/** The most pages fetched ahead from one page. */
const MOST = 12;
/** Pages per request: each runs its own loader, and a request's database calls add up. */
const PER_REQUEST = 4;
/** Pages not worth fetching ahead: forms open blank or from data already here, reports are heavy. */
const SKIP = /(New|Edit|Import)$|^(reports|work|settle|profileDetails|profileManage)$/;

let generation = 0;

function wanted(root: ParentNode): PageKey[] {
	const keys = new Set<PageKey>();
	for (const link of root.querySelectorAll('a[href^="/"]')) {
		if (keys.size >= MOST) break;
		if (link.closest('[data-no-prefetch]')) continue;
		// getAttribute, not .href: a link inside a chart (SVG) has no plain href.
		const url = new URL(link.getAttribute('href') ?? '', location.href);
		if (url.origin !== location.origin || url.pathname === location.pathname) continue;
		for (const key of pageKeysFor(url)) {
			const page = pageOfKey(key);
			if (!page || SKIP.test(page.name)) continue;
			if (peek(key)?.fresh) continue;
			keys.add(key);
		}
	}
	return [...keys];
}

const idle = () =>
	new Promise<void>((resolve) => {
		if ('requestIdleCallback' in window) requestIdleCallback(() => resolve(), { timeout: 2000 });
		else setTimeout(resolve, 300);
	});

/** Fetches ahead what the page on screen links to (called after each move settles). */
export async function prefetchLinks(root: ParentNode | null) {
	if (!root) return;
	const connection = (navigator as { connection?: { saveData?: boolean } }).connection;
	if (connection?.saveData) return;
	const mine = ++generation;
	await idle();
	if (mine !== generation || document.visibilityState !== 'visible') return;
	const keys = wanted(root);
	for (let start = 0; start < keys.length; start += PER_REQUEST) {
		// A newer page has opened since: its links matter more.
		if (mine !== generation) return;
		// One request for the lot (asked for in the same moment); a page that's gone or sends you
		// elsewhere just isn't kept.
		const results = await Promise.allSettled(
			keys.slice(start, start + PER_REQUEST).map((key) => ensure(fetch, [key]))
		);
		if (results.every((result) => result.status === 'rejected')) return; // offline, most likely
	}
}
