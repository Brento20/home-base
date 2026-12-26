/**
 * home base's service worker. SvelteKit registers it automatically.
 *
 * - The app shell (built JS and CSS) and the static files are cached on install, so the app opens
 *   instantly and works without signal.
 * - Pages are fetched from the network first. If that fails, or takes longer than a few seconds,
 *   the last saved copy is shown instead, so a shopping list still opens in a shop with no
 *   reception. Pages never seen before fall back to /offline.html.
 * - Their data, the tabs' screens (/screen/…) and older feed posts are kept and used without
 *   asking the server while they're fresh, then shown at once while a fresh copy is fetched
 *   behind them (src/lib/saved-data.ts says how long). Any change (a POST) forgets them all.
 * - Profile and feed photos are cached once fetched (their URLs change whenever the photo does).
 * - Built files that load later than install (some styles do) are kept the first time they load.
 * - Form submissions and anything that changes data always go to the network.
 * - Signing out deletes every saved page and copy, so nothing personal is left on the phone.
 * - Phone notifications (web push, src/lib/features/notifications): it shows each one as it
 *   arrives, sets the app icon's count, and opens the right page when one's tapped.
 */
import { immutable, assets } from '$app/manifest';
import { version } from '$app/env';
import { self } from '$app/service-worker';
import {
	SAVED_AT,
	keepableData,
	savedKey,
	savedKind,
	savedUse,
	type SavedKind
} from '#lib/saved-data.js';

const SHELL = `shell-${version}`;
const PAGES = 'pages';
/** Page data, screens and feed lists, under savedKey (src/lib/saved-data.ts). */
const DATA = 'data';
const OFFLINE_PAGE = '/offline.html';
/** How long to wait for the network before showing the saved copy of a page. */
const NETWORK_TIMEOUT_MS = 4000;
/**
 * How long a request can go unanswered before a second copy is sent (`hedgedFetch`). The server
 * answers in well under a second; a phone's connection can stall after the app has been in the
 * background, and a fresh request usually gets through while the stuck one is still waiting.
 */
const HEDGE_MS = 1500;
/** Slower than this, a request is noted in the connection log (src/lib/ui/connection-log.ts). */
const SLOW_MS = 1500;

// Splash screens are only read by iOS when the app is added to the home screen, so they aren't
// worth downloading again for offline use.
// SvelteKit lists these relative to the site root ("_app/immutable/…"), so they're made absolute
// to compare with request paths.
const shellFiles = [...immutable, ...assets]
	.map((file) => `/${file.path.replace(/^\//, '')}`)
	.filter((path) => !path.startsWith('/splash/'));

// Fetched on install: the built app (one script, one stylesheet, their fonts; see
// bundleStrategy in vite.config.ts), the display font and the offline page. Icons, the manifest
// and the rest are kept the first time something asks for them, so installing a new version is a
// handful of requests rather than one per file.
// The games' own code (the mahjong table's three.js and physics, Bin Chicken; tools/lazy-game.ts)
// is left out: only people who play fetch it, and it's kept once they have.
const installFiles = shellFiles.filter(
	(path) =>
		(path.startsWith('/_app/immutable/') && !path.startsWith('/_app/immutable/games/')) ||
		path.endsWith('.woff2') ||
		path === OFFLINE_PAGE
);

self.addEventListener('install', (event) => {
	event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(installFiles)));
});

self.addEventListener('activate', (event) => {
	// Old app shells go, and saved data (a new version may expect it in a new shape); saved pages
	// stay, since they're still useful offline.
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys.filter((key) => key !== SHELL && key !== PAGES).map((key) => caches.delete(key))
				)
			)
			// Opening the app: the browser starts fetching the page while this worker wakes,
			// instead of after (iOS can take a second to wake it). See fromNetworkFirst.
			.then(() => self.registration.navigationPreload?.enable().catch(() => {}))
			.then(() => self.clients.claim())
	);
});

interface PushMessage {
	title?: string;
	body?: string;
	url?: string;
	tag?: string;
	badge?: number;
}

// A notification arriving. iOS requires every push to show one, so a message that can't be read
// still shows something rather than nothing.
self.addEventListener('push', (event) => {
	let message: PushMessage = {};
	try {
		message = event.data?.json() ?? {};
	} catch {
		message = { body: event.data?.text() };
	}
	const count = typeof message.badge === 'number' ? message.badge : null;
	const badge =
		count !== null && 'setAppBadge' in self.navigator
			? self.navigator.setAppBadge(count).catch(() => {})
			: Promise.resolve();
	event.waitUntil(
		Promise.all([
			self.registration.showNotification(message.title || 'home base', {
				body: message.body ?? '',
				tag: message.tag,
				icon: '/icons/icon-192.png',
				badge: '/icons/icon-192.png',
				data: { url: message.url ?? '/' }
			}),
			badge
		])
	);
});

// Tapping one: back to the app if it's open (and to the page it's about), else open it there.
self.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const target = new URL(event.notification.data?.url ?? '/', self.location.origin);
	if (target.origin !== self.location.origin) return;
	event.waitUntil(
		self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
			const open = windows[0];
			if (open) {
				await open.focus();
				return open.navigate(target.href);
			}
			return self.clients.openWindow(target.href);
		})
	);
});

// The page asks for these: "Refresh" on the update notice, and pull to refresh (forget the saved
// data first, so everything comes fresh; it answers on the port once done).
self.addEventListener('message', (event) => {
	if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
	if (event.data?.type === 'forget-data') {
		event.waitUntil(forgetData().then(() => event.ports[0]?.postMessage('done')));
	}
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;

	// Anything that changes data: every saved copy may now be out of date, so they all go (before
	// the page reloads, which waits for this answer). Signing out takes saved pages too.
	if (request.method !== 'GET') {
		event.waitUntil(forgetData());
		if (url.pathname === '/logout' || url.pathname === '/account/delete')
			event.waitUntil(caches.delete(PAGES));
		return;
	}

	// Renewing the sign-in (src/routes/session): straight to the network, never sent twice. A
	// second renewal with the same token would end the session.
	if (url.pathname === '/session') return;

	// Built files never change once deployed (their names carry a hash), so they're safe to keep.
	// Not every one is in the install list, so any that load later are kept as they arrive.
	if (shellFiles.includes(url.pathname) || url.pathname.startsWith('/_app/immutable/')) {
		event.respondWith(fromCacheFirst(request, SHELL));
		return;
	}

	// Profile photos change URL with every new photo; a feed post's photo never changes.
	if (url.pathname.startsWith('/avatars/') || url.pathname.startsWith('/feed/photos/')) {
		event.respondWith(fromCacheFirst(request, PAGES));
		return;
	}

	// Page data, tabs' screens, older posts: the saved copy while it's fresh (saved-data.ts).
	const kind = savedKind(url, request.headers.get('accept'));
	if (kind) {
		event.respondWith(fromSaved(request, kind, event));
		return;
	}

	if (request.mode === 'navigate') {
		event.respondWith(fromNetworkFirst(request, event));
		return;
	}

	// The app's other data requests: never kept, but a stalled one is sent again rather than
	// left hanging.
	if (request.headers.get('accept')?.includes('application/json')) {
		event.respondWith(hedgedFetch(request, event));
	}
});

/** Bumped each time saved data is forgotten, so a fetch already on its way doesn't save it back. */
let generation = 0;
/** Fresh copies being fetched behind a saved one, by key, so two pages asking share one. */
const refetching = new Map<string, Promise<void>>();

async function forgetData() {
	generation += 1;
	refetching.clear();
	await caches.delete(DATA);
}

/** The request for a key, as the page sent it, but asking for all of a page's loads. */
const requestFor = (key: string, request: Request, signal?: AbortSignal) =>
	new Request(key, { headers: request.headers, credentials: 'same-origin', signal });

/**
 * Saves a fetched copy, stamped with when, unless saved data was forgotten since it was asked
 * for, or it's an answer not worth keeping (a failure, a redirect to sign in). Returns the body.
 */
async function save(key: string, kind: SavedKind, response: Response, asked: number) {
	if (!response.ok || response.redirected || response.type !== 'basic') return null;
	const body = await response.text();
	if (asked !== generation) return null;
	if (kind === 'data' && !keepableData(body)) return null;
	const headers = new Headers(response.headers);
	headers.set(SAVED_AT, String(Date.now()));
	// One copy per key: a Vary header would let an older copy sit beside the new one and win.
	headers.delete('vary');
	const cache = await caches.open(DATA);
	await cache.delete(key, { ignoreVary: true });
	await cache.put(key, new Response(body, { status: response.status, headers }));
	return body;
}

/**
 * Data the phone may already have (saved-data.ts): the saved copy while it's fresh; a stale one
 * at once, with a fresh copy fetched behind it (open pages hear if it changed); otherwise the
 * network, with the saved copy (however old) if that fails or takes too long.
 */
async function fromSaved(request: Request, kind: SavedKind, event: FetchEvent) {
	const key = savedKey(new URL(request.url));
	const saved = await (await caches.open(DATA)).match(key, { ignoreVary: true });
	const savedAt = Number(saved?.headers.get(SAVED_AT));
	const use = savedUse(saved && savedAt ? Date.now() - savedAt : null);

	if (saved && use === 'use') return saved;
	if (saved && use === 'use-and-refetch') {
		event.waitUntil(refetch(key, kind, request, saved.clone(), event));
		return saved;
	}

	const asked = generation;
	const network = hedgedFetch(requestFor(key, request), event).then((response) => {
		event.waitUntil(save(key, kind, response.clone(), asked).catch(() => null));
		if (signedOut(response)) event.waitUntil(forgetAll());
		return response;
	});
	return withFallback(network, async () => saved ?? null, kind);
}

/** Fetches a fresh copy behind a stale one and, if it differs, tells open pages to reload it. */
function refetch(
	key: string,
	kind: SavedKind,
	request: Request,
	stale: Response,
	event: FetchEvent
) {
	const running = refetching.get(key);
	if (running) return running;
	const asked = generation;
	const job = hedgedFetch(requestFor(key, request), event, true)
		.then(async (response) => {
			if (signedOut(response)) return forgetAll();
			const body = await save(key, kind, response, asked);
			if (body === null || body === (await stale.text())) return;
			const windows = await self.clients.matchAll({ type: 'window' });
			for (const window of windows) window.postMessage({ type: 'data-updated', url: key });
		})
		.catch(() => {
			// Offline or stalled: the stale copy stands, and the next visit tries again.
		})
		.finally(() => {
			if (refetching.get(key) === job) refetching.delete(key);
		});
	refetching.set(key, job);
	return job;
}

/** Sent to the signed-out page: the session has gone. */
const signedOut = (response: Response) =>
	response.redirected && new URL(response.url).pathname === '/welcome';

/** Forgets everything personal: saved pages and data. */
const forgetAll = () => Promise.all([caches.delete(PAGES), forgetData()]).then(() => {});

/**
 * Fetches, and if nothing has come back after HEDGE_MS, sends the same request again; whichever
 * answers first is used and the other is cancelled. Only for GETs, which are safe to send twice.
 * Not for page navigations (their redirects can't be re-sent from here). Each time it has to
 * send a second copy, open pages hear about it, for the connection log (connection-log.ts).
 */
function hedgedFetch(request: Request, event: FetchEvent, background = false): Promise<Response> {
	const started = Date.now();
	const path = new URL(request.url).pathname;
	return new Promise<Response>((resolve, reject) => {
		const copies: { controller: AbortController; failed: boolean }[] = [];
		let done = false;
		const send = () => {
			const copy = { controller: new AbortController(), failed: false };
			copies.push(copy);
			const which = copies.length === 1 ? 'first' : 'second';
			fetch(new Request(request, { signal: copy.controller.signal })).then(
				(response) => {
					if (done) return;
					done = true;
					clearTimeout(timer);
					for (const other of copies) if (other !== copy) other.controller.abort();
					const ms = Date.now() - started;
					// Slow, or needed a second copy: tell the connection log, with the server's own
					// account of its time (Server-Timing), so a slow answer can be pinned on the
					// connection or the server.
					if (copies.length > 1 || ms > SLOW_MS) {
						event.waitUntil(
							tell({
								path,
								which: copies.length > 1 ? which : null,
								ms,
								server: response.headers.get('server-timing') ?? '',
								background
							})
						);
					}
					resolve(response);
				},
				(error) => {
					copy.failed = true;
					// Every copy sent so far has failed (offline, say): let the caller fall back.
					if (done || !copies.every((entry) => entry.failed)) return;
					done = true;
					clearTimeout(timer);
					reject(error);
				}
			);
		};
		// Read only from the answers' callbacks, which always come after this line.
		const timer = setTimeout(() => !done && send(), HEDGE_MS);
		send();
	});
}

/** Tells open pages about a slow request: how long, which copy answered, the server's timing. */
async function tell(detail: {
	path: string;
	which: 'first' | 'second' | null;
	ms: number;
	server: string;
	/** Fetching a fresh copy behind a saved one: nobody was waiting for it. */
	background: boolean;
}) {
	const windows = await self.clients.matchAll({ type: 'window' });
	for (const window of windows) window.postMessage({ type: 'slow-request', ...detail });
}

/**
 * Saves the data SvelteKit fetches when moving to this page within the app, so it's there
 * offline (SvelteKit can't fall back from a missing data file) and for the next visit.
 */
async function saveDataFor(page: URL) {
	const dataUrl = new URL(page);
	dataUrl.pathname = `${page.pathname.replace(/\/$/, '')}/__data.json`;
	const key = savedKey(dataUrl);
	const saved = await (await caches.open(DATA)).match(key, { ignoreVary: true });
	if (saved && savedUse(Date.now() - Number(saved.headers.get(SAVED_AT))) === 'use') return;
	const asked = generation;
	try {
		await save(key, 'data', await fetch(key, { credentials: 'same-origin' }), asked);
	} catch {
		// Offline already: the page itself is saved, which is what matters most.
	}
}

async function fromCacheFirst(request: Request, cacheName: string) {
	// Servers often mark files as varying by Origin, and SvelteKit fetches styles both with and
	// without one; the file is the same either way.
	const cached = await caches.match(request, { ignoreVary: true });
	if (cached) return cached;
	const response = await fetch(request);
	if (response.ok) await (await caches.open(cacheName)).put(request, response.clone());
	return response;
}

/**
 * The network's answer if it comes in time; otherwise the saved copy (and the network's answer,
 * however late, if there's none). Offline with nothing saved: a network error for data (SvelteKit
 * then loads the whole page, which can come from its saved copy), the offline page for a page.
 */
async function withFallback(
	network: Promise<Response>,
	saved: () => Promise<Response | null | undefined>,
	kind: SavedKind | 'page'
) {
	const timeout = new Promise<'timeout'>((resolve) =>
		setTimeout(() => resolve('timeout'), NETWORK_TIMEOUT_MS)
	);
	try {
		const first = await Promise.race([network, timeout]);
		if (first !== 'timeout') return first;
		return (await saved()) ?? (await network);
	} catch {
		const copy = await saved();
		if (copy) return copy;
		if (kind !== 'page') return Response.error();
		return (
			(await caches.match(OFFLINE_PAGE, { ignoreVary: true })) ??
			new Response('Offline', { status: 503 })
		);
	}
}

/**
 * A page: the network if it answers in time; otherwise the last copy saved for it. A slow answer
 * still updates the saved copy when it eventually arrives.
 */
async function fromNetworkFirst(request: Request, event: FetchEvent) {
	const cache = await caches.open(PAGES);
	// The response goes to the page the moment it starts arriving; the saved copy is written
	// alongside. (Waiting for cache.put would hold the page until the whole body had downloaded.)
	// The page the browser started fetching while this worker woke (navigation preload), if it
	// did; otherwise fetched now.
	const network = (
		(event.preloadResponse as Promise<Response | undefined> | undefined)?.then(
			(preloaded) => preloaded ?? fetch(request),
			() => fetch(request)
		) ?? fetch(request)
	).then((response) => {
		// Only keep complete, signed-in pages: not redirects (to sign in) or errors.
		if (response.ok && !response.redirected && response.type === 'basic') {
			event.waitUntil(
				cache.put(request, response.clone()).then(() => saveDataFor(new URL(request.url)))
			);
		}
		// Landing on the signed-out page means the session has gone: forget everything saved.
		if (signedOut(response)) event.waitUntil(forgetAll());
		return response;
	});
	return withFallback(network, () => cache.match(request, { ignoreVary: true }), 'page');
}
