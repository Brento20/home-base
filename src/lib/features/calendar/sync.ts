import { DavError, type CalDav, type EventFile } from './caldav.js';
import { readOccurrences, type Occurrence } from './ical-event.js';

/**
 * Bringing one calendar's events in (step 3 of the calendar plan), kept apart from the database
 * and from iCloud so tests can run it against stand-ins of both.
 *
 * Each run looks at a window: the last week and the next 90 days, in the home's time zone. If
 * the calendar's change tag and the window's first day are both as last time, there's nothing
 * to do. Otherwise it asks which events the window holds (addresses and versions only), fetches
 * the new and changed ones, and forgets the ones that have gone. An event that ended before the
 * window is history: it stays as it was.
 *
 * A Worker on the free plan gets 10 ms of CPU a run, and reading an event takes about half a
 * millisecond (a series about a tenth of one per day it has in the window), so a run reads at
 * most `budget` events' worth. A calendar with more to read carries on
 * next run; whatever was saved is already up to date, so nothing is read twice.
 */

/** Days of the past and the future each calendar is read for. */
export const WINDOW_PAST_DAYS = 7;
export const WINDOW_FUTURE_DAYS = 90;

/** How many days of a series cost as much to read as one ordinary event. */
const OCCURRENCES_PER_EVENT = 25;

/** What sync needs to know about a calendar. */
export interface SyncSource {
	id: string;
	url: string;
	ctag: string | null;
	/** The window's first day when it was last read in full (YYYY-MM-DD), or null. */
	windowFrom: string | null;
	/** The home's time zone. */
	timeZone: string;
}

/** An event as last saved: its address (as `eventKey` spells it), version and last end. */
export interface SavedFile {
	key: string;
	etag: string;
	endsAt: string | null;
}

/** An event read from a file: its occurrences in the window, ready to become plans. */
export interface ReadFile {
	key: string;
	href: string;
	etag: string;
	uid: string;
	ics: string;
	/** When its last occurrence ends, or null when none falls in the window. */
	endsAt: string | null;
	occurrences: Occurrence[];
}

/** Where sync keeps what it reads (the database, or a stand-in). */
export interface SyncStore {
	savedFiles(sourceId: string): Promise<SavedFile[]>;
	/** Saves the files and makes their plans match their occurrences. */
	saveFiles(sourceId: string, files: ReadFile[]): Promise<void>;
	/** Forgets these events and their plans. */
	removeFiles(sourceId: string, keys: string[]): Promise<void>;
	/** The calendar is read in full up to this change tag and window. */
	finished(sourceId: string, ctag: string | null, windowFrom: string): Promise<void>;
}

export type SyncOutcome =
	| { kind: 'unchanged' }
	| { kind: 'synced'; read: number; removed: number; done: boolean }
	| { kind: 'problem'; problem: DavError['problem'] };

/** One spelling of an event's address, whichever way the server wrote it. */
export function eventKey(href: string) {
	try {
		return decodeURIComponent(new URL(href).pathname);
	} catch {
		return href;
	}
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Today's date (YYYY-MM-DD) in a zone. */
export function dayIn(zone: string, now: Date) {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: zone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(now);
	return parts;
}

const addDays = (date: string, days: number) => {
	const [y, m, d] = date.split('-').map(Number);
	const next = new Date(Date.UTC(y, m - 1, d + days));
	return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
};

/**
 * The window as instants. A day either side of the home's midnights, so a zone a few hours away
 * can't push an event out; the occurrences themselves are cut to the window when read.
 */
export function windowFor(zone: string, now: Date) {
	const today = dayIn(zone, now);
	const from = addDays(today, -WINDOW_PAST_DAYS);
	const until = addDays(today, WINDOW_FUTURE_DAYS + 1);
	return {
		windowFrom: from,
		from: Date.parse(`${from}T00:00:00Z`) - 86_400_000,
		until: Date.parse(`${until}T00:00:00Z`) + 86_400_000
	};
}

/** Reads a fetched file into what the store keeps. */
export function readFile(
	file: EventFile,
	{ timeZone, from, until }: { timeZone: string; from: number; until: number }
): ReadFile {
	const occurrences = readOccurrences(file.data, { timeZone, from, until });
	let endsAt: number | null = null;
	for (const each of occurrences) {
		const end = Date.parse(each.endsAt ?? each.startsAt);
		if (endsAt === null || end > endsAt) endsAt = end;
	}
	return {
		key: eventKey(file.href),
		href: file.href,
		etag: file.etag,
		uid: occurrences[0]?.uid ?? /^UID:(.*)$/m.exec(file.data)?.[1]?.trim() ?? '',
		ics: file.data,
		endsAt: endsAt === null ? null : new Date(endsAt).toISOString(),
		occurrences
	};
}

/**
 * Brings one calendar up to date, reading at most `budget` events. Problems with iCloud come
 * back as an outcome; problems with the store are thrown.
 */
export async function syncCalendar(
	source: SyncSource,
	dav: CalDav,
	store: SyncStore,
	{ now = new Date(), budget = 6 }: { now?: Date; budget?: number } = {}
): Promise<SyncOutcome> {
	const window = windowFor(source.timeZone, now);
	try {
		const ctag = await dav.ctag(source.url);
		if (ctag && ctag === source.ctag && window.windowFrom === source.windowFrom)
			return { kind: 'unchanged' };

		const [inWindow, saved] = await Promise.all([
			dav.window(source.url, window.from, window.until),
			store.savedFiles(source.id)
		]);
		const savedByKey = new Map(saved.map((file) => [file.key, file]));
		const present = new Set<string>();
		const toRead: string[] = [];
		for (const version of inWindow) {
			const key = eventKey(version.href);
			present.add(key);
			if (savedByKey.get(key)?.etag !== version.etag) toRead.push(version.href);
		}

		// Gone from the window: deleted, or moved out of it. History (ended before the window)
		// is left alone; it can't be told apart from a deletion without reading it.
		const gone = saved
			.filter((file) => !present.has(file.key))
			.filter((file) => file.endsAt === null || Date.parse(file.endsAt) >= window.from)
			.map((file) => file.key);
		if (gone.length) await store.removeFiles(source.id, gone);

		const batch = toRead.slice(0, Math.max(0, budget));
		const read: ReadFile[] = [];
		if (batch.length) {
			const files = await dav.events(source.url, batch);
			// A series costs more to read the more days it has in the window (a daily one, about
			// 25 times an ordinary event), so the budget counts those too.
			let spent = 0;
			for (const file of files) {
				if (spent >= budget) break;
				const each = readFile(file, {
					timeZone: source.timeZone,
					from: window.from,
					until: window.until
				});
				read.push(each);
				spent += 1 + Math.floor(each.occurrences.length / OCCURRENCES_PER_EVENT);
			}
			await store.saveFiles(source.id, read);
		}

		const done = read.length === toRead.length;
		// Only a calendar read in full is marked up to date, so the next run carries on.
		if (done) await store.finished(source.id, ctag, window.windowFrom);
		return { kind: 'synced', read: read.length, removed: gone.length, done };
	} catch (problem) {
		if (problem instanceof DavError) return { kind: 'problem', problem: problem.problem };
		throw problem;
	}
}
