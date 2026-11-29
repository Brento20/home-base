/**
 * home base's service worker. SvelteKit registers it automatically.
 *
 * - The app shell (built JS and CSS) and the static files are cached on install, so the app opens
 *   instantly and works without signal.
 * - Pages, their data and the tabs' screens (/screen/…) are fetched from the network first. If that fails, or takes longer than
 *   a few seconds, the last saved copy is shown instead, so a shopping list still opens in a shop
 *   with no reception. Pages never seen before fall back to /offline.html.
 * - Profile and feed photos are cached once fetched (their URLs change whenever the photo does).
 * - Built files that load later than install (some styles do) are kept the first time they load.
 * - Form submissions and anything that changes data always go to the network.
 * - Signing out deletes every saved page, so nothing personal is left on the phone.
 * - Phone notifications (web push, src/lib/features/notifications): it shows each one as it
 *   arrives, sets the app icon's count, and opens the right page when one's tapped.
 */
import { immutable, assets } from '$app/manifest';
import { version } from '$app/env';
import { self } from '$app/service-worker';

const SHELL = `shell-${version}`;
const PAGES = 'pages';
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

self.addEventListener('install', (event) => {
	event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(shellFiles)));
});

self.addEventListener('activate', (event) => {
	// Old app shells go; saved pages stay, since they're still useful offline.
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys.filter((key) => key !== SHELL && key !== PAGES).map((key) => caches.delete(key))
				)
			)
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

// The page asks for this when someone taps "Refresh" on the update notice.
self.addEventListener('message', (event) => {
	if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;

	if (request.method !== 'GET') {
		if (url.pathname === '/logout') event.waitUntil(caches.delete(PAGES));
		return;
	}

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

	// A tab's data (src/lib/ui/screen.ts) is kept like a page, so tabs still open offline.
	if (url.pathname.startsWith('/screen/')) {
		event.respondWith(fromNetworkFirst(request, 'screen', event));
		return;
	}

	const isPageData = url.pathname.endsWith('/__data.json');
	if (request.mode === 'navigate' || isPageData) {
		event.respondWith(fromNetworkFirst(request, isPageData ? 'data' : 'page', event));
		return;
	}

	// The app's own data requests (older feed posts, more plans…): never kept, but a stalled one
	// is sent again rather than left hanging.
	if (request.headers.get('accept')?.includes('application/json')) {
		event.respondWith(hedgedFetch(request, event));
	}
});

/**
 * Fetches, and if nothing has come back after HEDGE_MS, sends the same request again; whichever
 * answers first is used and the other is cancelled. Only for GETs, which are safe to send twice.
 * Not for page navigations (their redirects can't be re-sent from here). Each time it has to
 * send a second copy, open pages hear about it, for the connection log (connection-log.ts).
 */
function hedgedFetch(request: Request, event: FetchEvent): Promise<Response> {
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
								server: response.headers.get('server-timing') ?? ''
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
}) {
	const windows = await self.clients.matchAll({ type: 'window' });
	for (const window of windows) window.postMessage({ type: 'slow-request', ...detail });
}

/** Saves the data SvelteKit fetches when moving to this page within the app. */
async function saveDataFor(page: URL, cache: Cache) {
	const dataUrl = new URL(`${page.pathname.replace(/\/$/, '')}/__data.json`, page.origin);
	try {
		const response = await fetch(dataUrl, { credentials: 'same-origin' });
		if (response.ok && !response.redirected) await cache.put(dataUrl, response);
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
	if (response.ok) (await caches.open(cacheName)).put(request, response.clone());
	return response;
}

/**
 * The network if it answers in time; otherwise the last copy saved for this page. A slow answer
 * still updates the saved copy when it eventually arrives.
 */
async function fromNetworkFirst(
	request: Request,
	kind: 'page' | 'data' | 'screen',
	event: FetchEvent
) {
	const isPageData = kind === 'data';
	const cache = await caches.open(PAGES);
	// Page data URLs carry a changing ?x-sveltekit-invalidated= query, so match on the path.
	const saved = () => cache.match(request, { ignoreSearch: isPageData, ignoreVary: true });

	// The response goes to the page the moment it starts arriving; the saved copy is written
	// alongside. (Waiting for cache.put would hold the page until the whole body had downloaded,
	// which stopped streamed data, like Today's feed, from showing anything early.)
	const network = (kind === 'page' ? fetch(request) : hedgedFetch(request, event)).then(
		(response) => {
			// Only keep complete, signed-in pages: not redirects (to sign in) or errors.
			if (response.ok && !response.redirected && response.type === 'basic') {
				event.waitUntil(
					cache.put(request, response.clone()).then(() => {
						// Moving between tabs fetches a page's data rather than the page. Offline,
						// SvelteKit can't fall back from a missing data file, so save it alongside.
						if (kind === 'page') return saveDataFor(new URL(request.url), cache);
					})
				);
			}
			// Landing on the signed-out page means the session has gone: forget saved pages.
			if (response.redirected && new URL(response.url).pathname === '/welcome') {
				event.waitUntil(caches.delete(PAGES));
			}
			return response;
		}
	);

	const timeout = new Promise<'timeout'>((resolve) =>
		setTimeout(() => resolve('timeout'), NETWORK_TIMEOUT_MS)
	);

	try {
		const first = await Promise.race([network, timeout]);
		if (first !== 'timeout') return first;
		const copy = await saved();
		return copy ?? (await network);
	} catch {
		const copy = await saved();
		if (copy) return copy;
		// A network error (rather than a 503) makes SvelteKit fall back to loading the whole page,
		// which can then come from its saved copy.
		if (kind !== 'page') return Response.error();
		return (
			(await caches.match(OFFLINE_PAGE, { ignoreVary: true })) ??
			new Response('Offline', { status: 503 })
		);
	}
}
