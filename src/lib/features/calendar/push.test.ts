import { describe, expect, it } from 'vitest';
import { caldav, type EventFile } from './caldav.js';
import { readEvent } from './ical-event.js';
import {
	pushChange,
	type OutboxItem,
	type PushPlan,
	type PushStore,
	type WrittenEvent
} from './push.js';
import { appleEvent, STAND_IN_BASE, standIn, type StandInCalendar } from './stand-in.js';

const SYDNEY = 'Australia/Sydney';
const URL_ = 'https://p01-caldav.example.test/1234/calendars/home/';
const KEY = '/1234/calendars/home/one.ics';
const NOW = new Date('2026-12-07T06:00:00Z');

const original = (title = 'Dinner', modified = '20261201T000000Z') =>
	appleEvent({
		uid: 'one',
		title,
		start: '20261212T190000',
		end: '20261212T210000',
		extra: [
			`LAST-MODIFIED:${modified}`,
			'X-APPLE-STRUCTURED-LOCATION;VALUE=URI:geo:1,2',
			'LOCATION:Firedoor'
		]
	});

const plan = (overrides: Partial<PushPlan> = {}): PushPlan => ({
	id: 'p1',
	title: 'Dinner',
	notes: '',
	location: 'Firedoor',
	startsAt: '2026-12-12T08:00:00.000Z',
	endsAt: '2026-12-12T10:00:00.000Z',
	allDay: false,
	sourceUid: 'one',
	calendarHref: KEY,
	...overrides
});

function setUp(
	events: StandInCalendar['events'],
	plans: PushPlan[],
	saved?: { etag: string; ics: string }
) {
	const calendar: StandInCalendar = { id: 'home', name: 'home base', ctag: 'c1', events };
	const server = standIn([calendar]);
	const dav = caldav(
		{ appleId: 'b@example.com', password: server.password },
		server.fetch,
		STAND_IN_BASE
	);
	const files = new Map<string, { etag: string; ics: string }>();
	if (saved) files.set(KEY, saved);
	const log: string[] = [];
	const store: PushStore = {
		plan: async (id) => plans.find((each) => each.id === id) ?? null,
		file: async (_, key) => files.get(key) ?? null,
		async written(_, written: PushPlan, event: WrittenEvent) {
			files.set(event.key, { etag: event.etag ?? '', ics: event.ics });
			written.calendarHref = event.key;
			log.push(`written ${event.key} ${event.etag}`);
		},
		async writtenDay(_, event) {
			files.set(event.key, { etag: event.etag ?? '', ics: event.ics });
			log.push('written day');
		},
		async reread(_, key, replaced) {
			const file = files.get(key);
			if (file) files.set(key, { ...file, etag: '' });
			log.push(`reread, replacing ${replaced}`);
		},
		async removed(item) {
			files.delete(item.key!);
			log.push(`removed ${item.key}`);
		},
		async keepTheirs(_, file: EventFile, replaced) {
			log.push(
				`kept theirs ${readEvent(file.data, { timeZone: SYDNEY })?.title}, replacing ${replaced}`
			);
		}
	};
	return { calendar, server, dav, store, files, log };
}

const put = (changedAt = '2026-12-07T05:00:00Z'): OutboxItem => ({
	id: 'o1',
	action: 'put',
	sourceId: 'home',
	sourceUrl: URL_,
	planId: 'p1',
	key: null,
	etag: null,
	changedAt,
	alertMinutes: null
});

describe('pushChange', () => {
	it('writes a new plan as a new event in the home base calendar', async () => {
		const { calendar, dav, store, log } = setUp(
			[],
			[plan({ sourceUid: null, calendarHref: null })]
		);
		expect(await pushChange(put(), dav, store, { timeZone: SYDNEY, now: NOW })).toEqual({
			kind: 'sent'
		});
		expect(log).toEqual(['written /1234/calendars/home/p1.ics p1.ics-1']);
		const written = readEvent(calendar.events[0].data, { timeZone: SYDNEY })!;
		expect(written).toMatchObject({ uid: 'p1@home-base', title: 'Dinner', location: 'Firedoor' });
	});

	it('gives a new event its place’s map pin, and leaves one Apple made alone', async () => {
		const pin = { address: '4 Central Ave, Eveleigh', latitude: -33.8939, longitude: 151.1916 };
		const fresh = setUp([], [plan({ sourceUid: null, calendarHref: null, pin })]);
		await pushChange(put(), fresh.dav, fresh.store, { timeZone: SYDNEY, now: NOW });
		expect(fresh.calendar.events[0].data).toContain('geo:-33.8939,151.1916');

		const ics = original();
		const there = setUp(
			[{ name: 'one.ics', etag: 'v1', data: ics, from: 0, until: 8.64e15 }],
			[plan({ title: 'Dinner for six', pin })],
			{ etag: 'v1', ics }
		);
		await pushChange(put(), there.dav, there.store, { timeZone: SYDNEY, now: NOW });
		expect(there.calendar.events[0].data).toContain(
			'X-APPLE-STRUCTURED-LOCATION;VALUE=URI:geo:1,2'
		);
		expect(there.calendar.events[0].data).not.toContain('geo:-33.8939');
	});

	it('gives a new event the default alert, and never adds one to an event already there', async () => {
		const fresh = setUp([], [plan({ sourceUid: null, calendarHref: null })]);
		const item = { ...put(), alertMinutes: 30 };
		await pushChange(item, fresh.dav, fresh.store, { timeZone: SYDNEY, now: NOW });
		expect(fresh.calendar.events[0].data).toContain('TRIGGER:-PT30M');

		const ics = original();
		const there = setUp(
			[{ name: 'one.ics', etag: 'v1', data: ics, from: 0, until: 8.64e15 }],
			[plan({ title: 'Dinner for six' })],
			{ etag: 'v1', ics }
		);
		await pushChange(item, there.dav, there.store, { timeZone: SYDNEY, now: NOW });
		expect(there.calendar.events[0].data).toContain('SUMMARY:Dinner for six');
		expect(there.calendar.events[0].data).not.toContain('VALARM');
	});

	it('writes a change over the version it read, keeping the rest of the event', async () => {
		const ics = original();
		const { calendar, dav, store } = setUp(
			[{ name: 'one.ics', etag: 'v1', data: ics, from: 0, until: 8.64e15 }],
			[plan({ title: 'Dinner for six' })],
			{ etag: 'v1', ics }
		);
		expect(await pushChange(put(), dav, store, { timeZone: SYDNEY, now: NOW })).toEqual({
			kind: 'sent'
		});
		expect(calendar.events[0].data).toContain('SUMMARY:Dinner for six');
		expect(calendar.events[0].data).toContain('X-APPLE-STRUCTURED-LOCATION;VALUE=URI:geo:1,2');
	});

	it('sends nothing when nothing changed', async () => {
		const ics = original();
		const { server, dav, store } = setUp(
			[{ name: 'one.ics', etag: 'v1', data: ics, from: 0, until: 8.64e15 }],
			[plan()],
			{ etag: 'v1', ics }
		);
		expect(await pushChange(put(), dav, store, { timeZone: SYDNEY, now: NOW })).toEqual({
			kind: 'unchanged'
		});
		expect(server.seen.some((each) => each.startsWith('PUT'))).toBe(false);
	});

	it('keeps an edit made in Calendar after the change here', async () => {
		const { calendar, dav, store, log } = setUp(
			[
				{
					name: 'one.ics',
					etag: 'v2',
					data: original('Dinner at 8', '20261207T055000Z'),
					from: 0,
					until: 8.64e15
				}
			],
			[plan({ title: 'Dinner for six' })],
			{ etag: 'v1', ics: original() }
		);
		expect(
			await pushChange(put('2026-12-07T05:00:00Z'), dav, store, { timeZone: SYDNEY, now: NOW })
		).toEqual({
			kind: 'kept-theirs'
		});
		expect(log).toEqual(['kept theirs Dinner at 8, replacing edit']);
		expect(calendar.events[0].data).toContain('SUMMARY:Dinner at 8');
	});

	it('has nothing to say when both sides made the same change', async () => {
		const theirs = original('Dinner for six', '20261207T055000Z');
		const { dav, store, log } = setUp(
			[{ name: 'one.ics', etag: 'v2', data: theirs, from: 0, until: 8.64e15 }],
			[plan({ title: 'Dinner for six' })],
			{ etag: 'v1', ics: original() }
		);
		await pushChange(put('2026-12-07T05:00:00Z'), dav, store, { timeZone: SYDNEY, now: NOW });
		expect(log).toEqual(['kept theirs Dinner for six, replacing null']);
	});

	it('writes the change here over an older edit made in Calendar', async () => {
		const { calendar, dav, store } = setUp(
			[
				{
					name: 'one.ics',
					etag: 'v2',
					data: original('Dinner at 8', '20261207T040000Z'),
					from: 0,
					until: 8.64e15
				}
			],
			[plan({ title: 'Dinner for six' })],
			{ etag: 'v1', ics: original() }
		);
		expect(
			await pushChange(put('2026-12-07T05:00:00Z'), dav, store, { timeZone: SYDNEY, now: NOW })
		).toEqual({
			kind: 'sent'
		});
		expect(calendar.events[0].data).toContain('SUMMARY:Dinner for six');
	});

	it('puts an event deleted in Calendar back when it was edited here', async () => {
		const { calendar, dav, store } = setUp([], [plan({ title: 'Dinner for six' })], {
			etag: 'v1',
			ics: original()
		});
		expect(await pushChange(put(), dav, store, { timeZone: SYDNEY, now: NOW })).toEqual({
			kind: 'sent'
		});
		expect(calendar.events).toHaveLength(1);
	});

	it('deletes an event, or keeps it if it was changed in Calendar after', async () => {
		const deletion = (etag: string): OutboxItem => ({
			...put(),
			action: 'delete',
			planId: null,
			key: KEY,
			etag
		});
		const gone = setUp(
			[{ name: 'one.ics', etag: 'v1', data: original(), from: 0, until: 8.64e15 }],
			[]
		);
		expect(await pushChange(deletion('v1'), gone.dav, gone.store, { timeZone: SYDNEY })).toEqual({
			kind: 'sent'
		});
		expect(gone.calendar.events).toEqual([]);

		const changed = setUp(
			[
				{
					name: 'one.ics',
					etag: 'v2',
					data: original('Moved', '20261207T055000Z'),
					from: 0,
					until: 8.64e15
				}
			],
			[]
		);
		expect(
			await pushChange(deletion('v1'), changed.dav, changed.store, { timeZone: SYDNEY })
		).toEqual({
			kind: 'kept-theirs'
		});
		expect(changed.calendar.events).toHaveLength(1);
		expect(changed.log).toEqual(['kept theirs Moved, replacing delete']);

		const already = setUp([], []);
		expect(
			await pushChange(deletion('v1'), already.dav, already.store, { timeZone: SYDNEY })
		).toEqual({
			kind: 'gone'
		});
	});

	it('hands iCloud’s problems back: a revoked password, a read-only calendar', async () => {
		const { server, calendar, dav, store } = setUp(
			[],
			[plan({ sourceUid: null, calendarHref: null })]
		);
		server.password = 'changed';
		expect(await pushChange(put(), dav, store, { timeZone: SYDNEY })).toEqual({
			kind: 'problem',
			problem: 'signed-out'
		});
		server.password = 'abcd-efgh-ijkl-mnop';
		calendar.readOnly = true;
		expect(await pushChange(put(), dav, store, { timeZone: SYDNEY })).toEqual({
			kind: 'problem',
			problem: 'refused'
		});
	});
});
