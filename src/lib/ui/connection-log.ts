/**
 * A record, kept on this phone only, of requests to home base that took more than SLOW_MS, with
 * where the time went. The server answers in well under a second, so a slow one is the phone's
 * connection: this says whether it was the wait for the first byte (the request stalled on its
 * way or back), the service worker starting, or the download. Preferences › Connection shows it,
 * with a button to copy it. Also notes each time the service worker had to send a request twice
 * (`hedgedFetch` in src/service-worker) and which copy answered.
 */

const KEY = 'hb-slow-requests';
const SLOW_MS = 1500;
const KEEP = 25;

export interface SlowRequest {
	/** When, on this phone's clock. */
	at: string;
	path: string;
	totalMs: number;
	/** Starting the service worker, if one handled it. */
	workerMs: number | null;
	/** From asking to the first byte back: the connection and the server together. */
	waitMs: number | null;
	downloadMs: number | null;
	protocol: string;
	/** How long the app had been back on screen: stalls tend to follow time in the background. */
	sinceShownMs: number | null;
	/** Set when the service worker sent a second copy: which one answered. */
	retried?: 'first' | 'second';
}

let shownAt = Date.now();

function read(): SlowRequest[] {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? '[]') as SlowRequest[];
	} catch {
		return [];
	}
}

function keep(entry: SlowRequest) {
	try {
		localStorage.setItem(KEY, JSON.stringify([entry, ...read()].slice(0, KEEP)));
	} catch {
		// Storage full or off: the log is a nice-to-have.
	}
}

export const slowRequests = read;

export function clearSlowRequests() {
	try {
		localStorage.removeItem(KEY);
	} catch {
		// Nothing to clear.
	}
}

/** Ids in paths are long and say nothing here: /plans/40dc…/__data.json reads as /plans/…/. */
const tidy = (path: string) =>
	path.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '…');

const span = (from: number, to: number) => (from > 0 && to >= from ? Math.round(to - from) : null);

/** Starts listening. Returns a cleanup function. */
export function startConnectionLog(): () => void {
	if (typeof PerformanceObserver === 'undefined') return () => {};
	const onShown = () => {
		if (document.visibilityState === 'visible') shownAt = Date.now();
	};
	document.addEventListener('visibilitychange', onShown);

	const observer = new PerformanceObserver((list) => {
		for (const entry of list.getEntries() as PerformanceResourceTiming[]) {
			if (entry.duration < SLOW_MS) continue;
			const url = new URL(entry.name, location.href);
			if (url.origin !== location.origin) continue;
			keep({
				at: new Date(performance.timeOrigin + entry.startTime).toLocaleTimeString('en-AU'),
				path: tidy(url.pathname),
				totalMs: Math.round(entry.duration),
				workerMs: span(entry.workerStart, entry.fetchStart),
				waitMs: span(entry.requestStart || entry.fetchStart, entry.responseStart),
				downloadMs: span(entry.responseStart, entry.responseEnd),
				protocol: entry.nextHopProtocol || '',
				sinceShownMs: Math.max(0, Math.round(performance.timeOrigin + entry.startTime - shownAt))
			});
		}
	});
	try {
		observer.observe({ type: 'resource', buffered: true });
		observer.observe({ type: 'navigation', buffered: true });
	} catch {
		// An older browser without these: no log.
	}

	const onMessage = (event: MessageEvent) => {
		const data = event.data as {
			type?: string;
			path?: string;
			which?: 'first' | 'second';
			ms?: number;
		};
		if (data?.type !== 'hedged' || !data.path) return;
		keep({
			at: new Date().toLocaleTimeString('en-AU'),
			path: tidy(data.path),
			totalMs: data.ms ?? 0,
			workerMs: null,
			waitMs: null,
			downloadMs: null,
			protocol: '',
			sinceShownMs: Date.now() - shownAt,
			retried: data.which
		});
	};
	navigator.serviceWorker?.addEventListener('message', onMessage);

	return () => {
		observer.disconnect();
		document.removeEventListener('visibilitychange', onShown);
		navigator.serviceWorker?.removeEventListener('message', onMessage);
	};
}
