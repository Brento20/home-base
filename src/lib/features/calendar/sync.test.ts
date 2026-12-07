import { describe, expect, it } from 'vitest';
import { caldav } from './caldav.js';
import { appleEvent, STAND_IN_BASE, standIn, type StandInCalendar } from './stand-in.js';
import {
	eventKey,
	syncCalendar,
	windowFor,
	type ReadFile,
	type SavedFile,
	type SyncStore
} from './sync.js';

const SYDNEY = 'Australia/Sydney';
const NOW = new Date('2026-12-07T06:00:00Z'); // Monday 7 December, 5pm in Sydney
const URL_ = 'https://p01-caldav.example.test/1234/calendars/shared/';

const event = (name: string, uid: string, title: string, day: string, etag = `${name}-1`) => ({
	name,
	etag,
	data: appleEvent({
		uid,
		title,
		start: `${day.replaceAll('-', '')}T190000`,
		end: `${day.replaceAll('-', '')}T210000`
	}),
	from: Date.parse(`${day}T08:00:00Z`),
	until: Date.parse(`${day}T10:00:00Z`)
});

/** The database, in memory. */
function memoryStore() {
	const files = new Map<string, SavedFile & { file: ReadFile }>();
	const finished: { ctag: string | null; windowFrom: string }[] = [];
	const store: SyncStore = {
		async savedFiles() {
			return [...files.values()].map(({ key, etag, endsAt }) => ({ key, etag, endsAt }));
		},
		async saveFiles(_, read) {
			for (const file of read)
				files.set(file.key, { key: file.key, etag: file.etag, endsAt: file.endsAt, file });
		},
		async removeFiles(_, keys) {
			for (const key of keys) files.delete(key);
		},
		async finished(_, ctag, windowFrom) {
			finished.push({ ctag, windowFrom });
		}
	};
	const titles = () =>
		[...files.values()].flatMap(({ file }) => file.occurrences.map((each) => each.title)).sort();
	return { store, files, finished, titles };
}

function setUp(events: StandInCalendar['events']) {
	const calendar: StandInCalendar = { id: 'shared', name: 'Shared', ctag: 'c1', events };
	const server = standIn([calendar]);
	const dav = caldav(
		{ appleId: 'b@example.com', password: server.password },
		server.fetch,
		STAND_IN_BASE
	);
	const memory = memoryStore();
	let source = {
		id: 's1',
		url: URL_,
		ctag: null as string | null,
		windowFrom: null as string | null,
		timeZone: SYDNEY
	};
	const run = async (options: { now?: Date; budget?: number } = {}) => {
		const outcome = await syncCalendar(source, dav, memory.store, { now: NOW, ...options });
		const last = memory.finished.at(-1);
		if (last) source = { ...source, ctag: last.ctag, windowFrom: last.windowFrom };
		return outcome;
	};
	return { calendar, server, memory, run };
}

describe('syncCalendar', () => {
	it('brings in the window’s events and leaves the rest for later', async () => {
		const { memory, run } = setUp([
			event('a.ics', 'a', 'Dinner', '2026-12-12'),
			event('b.ics', 'b', 'Last week', '2026-12-01'),
			event('c.ics', 'c', 'Too long ago', '2026-11-20'),
			event('d.ics', 'd', 'Next autumn', '2027-04-20')
		]);
		expect(await run()).toEqual({ kind: 'synced', read: 2, removed: 0, done: true });
		expect(memory.titles()).toEqual(['Dinner', 'Last week']);
		expect(memory.finished).toEqual([{ ctag: 'c1', windowFrom: '2026-11-30' }]);
	});

	it('does nothing while the calendar and the day stay the same', async () => {
		const { server, run } = setUp([event('a.ics', 'a', 'Dinner', '2026-12-12')]);
		await run();
		server.seen.length = 0;
		expect(await run()).toEqual({ kind: 'unchanged' });
		expect(server.seen).toEqual(['PROPFIND /1234/calendars/shared/']);
	});

	it('fetches only what changed, and forgets what was deleted', async () => {
		const { calendar, server, memory, run } = setUp([
			event('a.ics', 'a', 'Dinner', '2026-12-12'),
			event('b.ics', 'b', 'Drinks', '2026-12-13')
		]);
		await run();
		calendar.events = [event('a.ics', 'a', 'Dinner at 8', '2026-12-12', 'a.ics-2')];
		calendar.ctag = 'c2';
		server.seen.length = 0;
		expect(await run()).toEqual({ kind: 'synced', read: 1, removed: 1, done: true });
		expect(memory.titles()).toEqual(['Dinner at 8']);
		expect(server.seen.filter((each) => each.startsWith('REPORT'))).toHaveLength(2);
	});

	it('reads a big calendar over several runs, a budget at a time', async () => {
		const days = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'];
		const { memory, run } = setUp(
			days.map((day, index) => event(`${index}.ics`, `u${index}`, `Plan ${index}`, day))
		);
		expect(await run({ budget: 2 })).toMatchObject({ read: 2, done: false });
		expect(memory.finished).toEqual([]);
		expect(await run({ budget: 2 })).toMatchObject({ read: 2, done: false });
		expect(await run({ budget: 2 })).toMatchObject({ read: 1, done: true });
		expect(memory.titles()).toHaveLength(5);
		expect(await run({ budget: 2 })).toEqual({ kind: 'unchanged' });
	});

	it('keeps history: an event that ended before the window stays', async () => {
		const { memory, run } = setUp([event('a.ics', 'a', 'Dinner', '2026-12-08')]);
		await run();
		// Ten days on, the window has moved past it.
		expect(await run({ now: new Date('2026-12-17T06:00:00Z') })).toMatchObject({ removed: 0 });
		expect(memory.titles()).toEqual(['Dinner']);
	});

	it('hands iCloud’s problems back rather than throwing', async () => {
		const { server, run } = setUp([event('a.ics', 'a', 'Dinner', '2026-12-12')]);
		server.password = 'changed';
		expect(await run()).toEqual({ kind: 'problem', problem: 'signed-out' });
		server.password = 'abcd-efgh-ijkl-mnop';
		server.down = 502;
		expect(await run()).toEqual({ kind: 'problem', problem: 'unreachable' });
	});
});

describe('the window', () => {
	it('runs from a week ago to 90 days on, by the home’s days', () => {
		const window = windowFor(SYDNEY, NOW);
		expect(window.windowFrom).toBe('2026-11-30');
		expect(new Date(window.from).toISOString()).toBe('2026-11-29T00:00:00.000Z');
		expect(new Date(window.until).toISOString()).toBe('2027-03-09T00:00:00.000Z');
	});

	it('spells an address one way', () => {
		expect(eventKey('https://p01.example.test/a/b%40c.ics')).toBe('/a/b@c.ics');
		expect(eventKey('/a/b@c.ics')).toBe('/a/b@c.ics');
	});
});
