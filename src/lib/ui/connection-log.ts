/**
 * A record, kept on this phone only, of requests to home base that took more than SLOW_MS, with
 * where the time went. The server answers in well under a second, so a slow one is the phone's
 * connection: this says whether it was the wait for the first byte (the request stalled on its
 * way or back), the service worker starting, or the download. /profile/preferences/connection
 * (linked from nowhere) shows it,
 * with a button to copy it. The service worker also reports each slow request it fetched, with
 * the server's own timing and, if it had to send it twice (`hedgedFetch`), which copy answered.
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
	/** Fetching a fresh copy behind a saved one: shown already, nobody was waiting. */
	background?: boolean;
	/** Set when the service worker sent a second copy: which one answered. */
	retried?: 'first' | 'second';
	/**
	 * The server's own account (its Server-Timing header), from the service worker: its total,
	 * the sign-in check, and the database. A small server total on a slow request means the time
	 * was the connection.
	 */
	server?: {
		totalMs: number | null;
		authMs: number | null;
		dbMs: number | null;
		calls: number | null;
	};
	/** Seen by the service worker (its own fetch), rather than by the page. */
	fromWorker?: boolean;
}

/** Reads "auth;dur=1.2, db;desc=\"3 calls\";dur=40.5, total;dur=52.0". */
export function parseServerTiming(header: string): NonNullable<SlowRequest['server']> {
	const dur = (name: string) => {
		const match = header.match(new RegExp(`(?:^|,\\s*)${name}(?:;[^,]*?)?;dur=([\\d.]+)`));
		return match ? Math.round(Number(match[1])) : null;
	};
	const calls = header.match(/db;desc="(\d+) calls?"/);
	return {
		totalMs: dur('total'),
		authMs: dur('auth'),
		dbMs: dur('db'),
		calls: calls ? Number(calls[1]) : null
	};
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
			which?: 'first' | 'second' | null;
			ms?: number;
			server?: string;
			background?: boolean;
		};
		if (data?.type !== 'slow-request' || !data.path) return;
		keep({
			at: new Date().toLocaleTimeString('en-AU'),
			path: tidy(data.path),
			totalMs: data.ms ?? 0,
			workerMs: null,
			waitMs: null,
			downloadMs: null,
			protocol: '',
			sinceShownMs: Date.now() - shownAt,
			...(data.which ? { retried: data.which } : {}),
			...(data.background ? { background: true } : {}),
			server: parseServerTiming(data.server ?? ''),
			fromWorker: true
		});
	};
	navigator.serviceWorker?.addEventListener('message', onMessage);

	return () => {
		observer.disconnect();
		document.removeEventListener('visibilitychange', onShown);
		navigator.serviceWorker?.removeEventListener('message', onMessage);
	};
}
