import { browser, version } from '$app/env';
import { forgetUnfinished } from '#lib/ui/unfinished.js';
import { QueryClient } from '@tanstack/svelte-query';
import { persistQueryClient } from '@tanstack/query-persist-client-core';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import * as devalue from 'devalue';
import { del, get, keys as storedKeys, set } from 'idb-keyval';
import { domainsOf, freshFor, pageOfKey, type DataKey } from './domains.js';
import { followSignOut } from './sign-out.js';

/**
 * The phone's copy of the app's data (domains.ts), held by TanStack Query: one copy per piece,
 * shared by every screen that shows it, used as is while fresh, shown at once and fetched again
 * behind it when stale, and saved to the phone (IndexedDB, per person) so the app opens with
 * what it last had. Requests are batched: whatever pieces are asked for in the same moment go in
 * one /data request, and a piece already on its way is never asked for twice.
 *
 * On the server (rendering a page) there's no cache: each page render fetches what it needs,
 * in one batch, and SvelteKit puts the answer in the page so the phone doesn't ask again.
 */

/** One piece's answer from /data. */
type Answer =
	| { value: unknown }
	| { failed: number; message?: string }
	| { redirect: { status: number; location: string } };

export class DataError extends Error {
	constructor(
		readonly key: string,
		readonly status: number,
		readonly reason?: string,
		/** Where the page's loader sent you instead (a redirect), if it did. */
		readonly location?: string
	) {
		super(reason ?? `Couldn’t load ${key} (${status})`);
	}
}

/** When this page started: copies older than this came from the phone's storage. */
const openedAt = Date.now();

/** How long a copy is kept at all (shown while a fresh one is fetched), and saved to the phone. */
const KEEP_MS = 24 * 60 * 60_000;

export const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			gcTime: KEEP_MS,
			// A stalled request is sent again by the service worker; here, once more after a server
			// error, never after a page that isn't there or a redirect.
			retry: (count, problem) =>
				count < 1 && !(problem instanceof DataError && problem.status < 500),
			// Each load says when to refetch (screen.ts); nothing refetches by itself.
			refetchOnWindowFocus: false,
			refetchOnReconnect: false,
			networkMode: 'always'
		}
	}
});

const queryKey = (key: string) => ['data', key] as const;

/** Fetches pieces in one request, in a fixed order (so a page and its hydration ask alike). */
async function fetchPieces(fetcher: typeof fetch, keys: string[]): Promise<Record<string, Answer>> {
	const query = [...keys].sort().join(',');
	const response = await fetcher(`/data?d=${encodeURIComponent(query)}`, {
		headers: { accept: 'application/json' }
	});
	// Sent to sign in: the session has gone. The whole app starts again from there, unless
	// you're already on a signed-out page (or that one), where going there again only reloads it.
	if (response.redirected && browser) {
		if (followSignOut(response.url, location.href)) location.assign(response.url);
		throw new Error('Signed out');
	}
	if (!response.ok) throw new DataError(query, response.status);
	return devalue.parse(await response.text()) as Record<string, Answer>;
}

interface Batch {
	keys: Set<string>;
	answers: Promise<Record<string, Answer>>;
}

// Batches waiting to go, by the fetch they'll use (each page render on the server has its own).
const waiting = new WeakMap<typeof fetch, Batch>();

/** Asks for one piece, in the batch going out this moment. */
function fetchPiece(fetcher: typeof fetch, key: string): Promise<unknown> {
	let batch = waiting.get(fetcher);
	if (!batch) {
		const keys = new Set<string>();
		batch = {
			keys,
			answers: new Promise((resolve) => setTimeout(resolve, 0)).then(() => {
				waiting.delete(fetcher);
				return fetchPieces(fetcher, [...keys]);
			})
		};
		waiting.set(fetcher, batch);
	}
	batch.keys.add(key);
	return batch.answers.then((answers) => {
		const answer = answers[key];
		if (!answer) throw new DataError(key, 500);
		if ('redirect' in answer)
			throw new DataError(key, answer.redirect.status, undefined, answer.redirect.location);
		if ('failed' in answer) throw new DataError(key, answer.failed, answer.message);
		return answer.value;
	});
}

/**
 * The phone's copy of a piece, if it has one: whether it's still fresh, and whether a save (or
 * pull to refresh) has marked it changed, so it must be fetched again before it's trusted.
 */
export function peek(key: DataKey): { value: unknown; fresh: boolean; changed: boolean } | null {
	if (!browser) return null;
	const state = queryClient.getQueryState(queryKey(key));
	if (!state || state.data === undefined) return null;
	// A copy brought back from the phone's storage is shown, but never trusted as fresh: it may
	// predate a change made just before the app was last closed.
	const fresh =
		!state.isInvalidated &&
		state.dataUpdatedAt >= openedAt &&
		Date.now() - state.dataUpdatedAt < freshFor(key);
	return { value: state.data, fresh, changed: state.isInvalidated };
}

// How many times each piece has been marked changed, so a fetch can tell if it happened mid-way.
const marks = new Map<string, number>();

/** One piece, asked for again if a save changed it while it was on its way. */
async function fetchCurrent(fetcher: typeof fetch, key: string): Promise<unknown> {
	for (;;) {
		const before = marks.get(key);
		const value = await fetchPiece(fetcher, key);
		if (marks.get(key) === before) return value;
	}
}

/**
 * The pieces, from the phone's copy where it's fresh (or `fresh: false` asks for none), the rest
 * in one request. On the server, always fetched.
 */
export async function ensure(
	fetcher: typeof fetch,
	keys: readonly DataKey[],
	options: { refetch?: boolean } = {}
): Promise<Record<string, unknown>> {
	const values = await Promise.all(
		keys.map((key) =>
			browser
				? queryClient.fetchQuery({
						queryKey: queryKey(key),
						queryFn: () => fetchCurrent(fetcher, key),
						// Copies from the phone's storage (older than this page) are fetched again.
						staleTime: (query) =>
							options.refetch || query.state.dataUpdatedAt < openedAt ? 0 : freshFor(key)
					})
				: fetchPiece(fetcher, key)
		)
	);
	return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}

/** Marks every piece in these domains out of date (a save changed them). */
export function staleDomains(domains: readonly string[] | 'all') {
	const predicate = (query: { queryKey: readonly unknown[] }) =>
		domains === 'all' || domainsOf(String(query.queryKey[1])).some((d) => domains.includes(d));
	for (const query of queryClient.getQueryCache().findAll({ predicate })) {
		const key = String(query.queryKey[1]);
		marks.set(key, (marks.get(key) ?? 0) + 1);
	}
	return queryClient.invalidateQueries({ predicate, refetchType: 'none' });
}

// Saves made on this phone, by domain, so their echo from Realtime (realtime.ts) is skipped.
const ECHO_MS = 4000;
const savedHere = new Map<string, number>();

/** A save on this phone changed these domains (save.svelte.ts). */
export function savedOnThisPhone(domains: readonly string[] | 'all') {
	if (domains === 'all') return;
	for (const domain of domains) savedHere.set(domain, Date.now());
}

export const savedHereLately = (domain: string, now = Date.now()) =>
	now - (savedHere.get(domain) ?? 0) < ECHO_MS;

/** Forgets the copy of every page at this address (it was just deleted). */
export function forgetAddress(path: string) {
	queryClient.removeQueries({
		predicate: (query) => pageOfKey(String(query.queryKey[1]))?.path === path
	});
}

/** Puts a piece the server sent with something else (a save's answer) straight in. */
export function putData(key: DataKey, value: unknown) {
	queryClient.setQueryData(queryKey(key), value);
}

// Saved to the phone ------------------------------------------------------------------------

const PREFIX = 'hb-data-';
let stopSaving: (() => void) | null = null;

/**
 * Saves the copy to the phone for this person and brings back what was saved last time.
 * Another person's saved data is deleted: a shared phone never shows the wrong home.
 */
export async function keepOnPhone(personId: string) {
	if (!browser || stopSaving || typeof indexedDB === 'undefined') return;
	const name = `${PREFIX}${personId}`;
	try {
		for (const key of await storedKeys())
			if (String(key).startsWith(PREFIX) && key !== name) await del(key);
	} catch {
		return; // Storage refused (private mode): the copy just lives in memory.
	}
	const persister = createAsyncStoragePersister({
		storage: {
			getItem: async (key) => (await get<string>(key)) ?? null,
			setItem: (key, value) => set(key, value),
			removeItem: (key) => del(key)
		},
		key: name,
		throttleTime: 1000,
		serialize: (data) => devalue.stringify(data),
		deserialize: (text) => devalue.parse(text)
	});
	const [unsubscribe, restored] = persistQueryClient({
		queryClient,
		persister,
		maxAge: KEEP_MS,
		buster: version
	});
	stopSaving = unsubscribe;
	await restored.catch(() => {});
}

/** Forgets every copy, in memory and on the phone (signing out, or pull to refresh). */
export async function forgetData({ onPhone = false } = {}) {
	queryClient.removeQueries();
	if (!onPhone || !browser) return;
	forgetUnfinished();
	stopSaving?.();
	stopSaving = null;
	try {
		for (const key of await storedKeys()) if (String(key).startsWith(PREFIX)) await del(key);
	} catch {
		// Nothing saved, or storage refused.
	}
}
