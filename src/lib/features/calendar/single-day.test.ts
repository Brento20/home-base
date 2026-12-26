import { describe, expect, it } from 'vitest';
import { caldav } from './caldav.js';
import { readDay, readOccurrences, removeDay, writeDay, type EventFields } from './ical-event.js';
import { planFromEvent } from './plan-fields.js';
import { pushChange, type OutboxItem, type PushPlan, type PushStore } from './push.js';
import { STAND_IN_BASE, standIn, type StandInCalendar } from './stand-in.js';

/** Changing one day of a repeating event: the file, then the push with its clashes. */

const SYDNEY = 'Australia/Sydney';
const NOW = new Date('2026-12-26T06:00:00Z');
const FIRST = '2027-01-06T07:00:00';
const SECOND = '2027-01-13T07:00:00';
const THIRD = '2027-01-20T07:00:00';

const file = (body: string[], times?: string[]) =>
	[
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Apple Inc.//iPhone OS 26.1//EN',
		'BEGIN:VEVENT',
		'UID:pilates',
		...(times ?? [
			'DTSTART;TZID=Australia/Sydney:20270106T070000',
			'DTEND;TZID=Australia/Sydney:20270106T080000'
		]),
		'RRULE:FREQ=WEEKLY;COUNT=4',
		'SUMMARY:Pilates',
		'LOCATION:Studio on Crown',
		'X-APPLE-STRUCTURED-LOCATION;VALUE=URI;X-TITLE="Studio on Crown":geo:-33.8,1',
		' 51.2',
		'LAST-MODIFIED:20261201T000000Z',
		'SEQUENCE:3',
		...body,
		'BEGIN:VALARM',
		'ACTION:DISPLAY',
		'TRIGGER:-PT30M',
		'END:VALARM',
		'END:VEVENT',
		'END:VCALENDAR',
		''
	].join('\r\n');

const window = {
	timeZone: SYDNEY,
	from: Date.parse('2026-12-20T00:00:00Z'),
	until: Date.parse('2027-03-20T00:00:00Z')
};
const days = (ics: string) =>
	readOccurrences(ics, window).map((day) => `${day.title} ${day.startsAt.slice(0, 16)}`);
const fieldsOf = (ics: string, day: string, changes: Partial<EventFields> = {}): EventFields => {
	const { uid, title, notes, location, startsAt, endsAt, allDay } = readDay(ics, day, {
		timeZone: SYDNEY
	})!;
	return { uid, title, notes, location, startsAt, endsAt, allDay, ...changes };
};
const options = { timeZone: SYDNEY, now: NOW };

describe('writeDay', () => {
	it('changes that day alone, leaving every line of the series as it was', () => {
		const original = file([]);
		const changed = writeDay(
			original,
			SECOND,
			fieldsOf(original, SECOND, {
				title: 'Pilates with Sam',
				startsAt: '2027-01-12T22:00:00.000Z',
				endsAt: '2027-01-12T23:00:00.000Z'
			}),
			options
		);
		expect(days(changed)).toEqual([
			'Pilates 2027-01-05T20:00',
			'Pilates with Sam 2027-01-12T22:00',
			'Pilates 2027-01-19T20:00',
			'Pilates 2027-01-26T20:00'
		]);
		const series = original.slice(
			original.indexOf('BEGIN:VEVENT'),
			original.indexOf('END:VCALENDAR')
		);
		expect(changed).toContain(series);
		const own = changed.slice(changed.indexOf(series) + series.length);
		expect(own).toContain('RECURRENCE-ID;TZID=Australia/Sydney:20270113T070000');
		expect(own).not.toContain('RRULE');
		// Its alert and Apple's pin come with it.
		expect(own).toContain('TRIGGER:-PT30M');
		expect(own).toContain('geo:-33.8,1\r\n 51.2');
		expect(own).toContain('SEQUENCE:4');
	});

	it('changes a day that already has its own event, without adding another', () => {
		const original = file([]);
		const once = writeDay(original, SECOND, fieldsOf(original, SECOND, { title: 'One' }), options);
		const twice = writeDay(once, SECOND, fieldsOf(once, SECOND, { title: 'Two' }), options);
		expect(twice.match(/BEGIN:VEVENT/g)).toHaveLength(2);
		expect(days(twice)[1]).toBe('Two 2027-01-12T20:00');
	});

	it('gives back the file untouched when nothing differs or there’s no such day', () => {
		const original = file([]);
		expect(writeDay(original, SECOND, fieldsOf(original, SECOND), options)).toBe(original);
		expect(
			writeDay(original, '2027-01-14T07:00:00', fieldsOf(original, SECOND, { title: 'X' }), options)
		).toBe(original);
	});

	it('keeps to dates for an all-day series, and to UTC for one written that way', () => {
		const allDay = file([], ['DTSTART;VALUE=DATE:20270106', 'DTEND;VALUE=DATE:20270107']);
		const named = writeDay(
			allDay,
			'2027-01-13',
			fieldsOf(allDay, '2027-01-13', { title: 'Off' }),
			options
		);
		expect(named).toContain('RECURRENCE-ID;VALUE=DATE:20270113');
		expect(named).toContain('DTEND;VALUE=DATE:20270114');
		expect(days(named)[1]).toBe('Off 2027-01-12T13:00');

		const utc = file([], ['DTSTART:20270105T200000Z', 'DTEND:20270105T210000Z']);
		const day = readOccurrences(utc, window)[1].occurrence;
		const moved = writeDay(utc, day, fieldsOf(utc, day, { title: 'Up' }), options);
		expect(moved).toContain('RECURRENCE-ID:20270112T200000Z');
		expect(days(moved)[1]).toBe('Up 2027-01-12T20:00');
	});
});

describe('removeDay', () => {
	it('skips that day, keeping days skipped before', () => {
		const original = file(['EXDATE;TZID=Australia/Sydney:20270106T070000']);
		const changed = removeDay(original, SECOND, options);
		expect(days(changed)).toEqual(['Pilates 2027-01-19T20:00', 'Pilates 2027-01-26T20:00']);
		expect(changed.match(/^EXDATE/gm)).toHaveLength(2);
	});

	it('takes a changed day’s own event with it', () => {
		const original = file([]);
		const once = writeDay(original, SECOND, fieldsOf(original, SECOND, { title: 'One' }), options);
		const changed = removeDay(once, SECOND, options);
		expect(changed.match(/BEGIN:VEVENT/g)).toHaveLength(1);
		expect(days(changed)).toHaveLength(3);
	});
});

const KEY = '/1234/calendars/home/pilates.ics';

function setUp(plans: Record<string, PushPlan>) {
	const ics = file([]);
	const calendar: StandInCalendar = {
		id: 'home',
		name: 'home base',
		ctag: 'c1',
		events: [{ name: 'pilates.ics', etag: 'v1', data: ics, from: 0, until: 8.64e15 }]
	};
	const server = standIn([calendar]);
	const dav = caldav(
		{ appleId: 'b@example.com', password: server.password },
		server.fetch,
		STAND_IN_BASE
	);
	let saved = { etag: 'v1', ics };
	const log: string[] = [];
	const unused = () => {
		throw new Error('For whole events only');
	};
	const store: PushStore = {
		plan: async (id) => plans[id] ?? null,
		file: async () => saved,
		writtenDay: async (_, event) => {
			saved = { etag: event.etag ?? '', ics: event.ics };
			log.push('written');
		},
		reread: async (_, __, replaced) => {
			saved = { ...saved, etag: '' };
			log.push(`reread ${replaced}`);
		},
		written: unused,
		removed: unused,
		keepTheirs: unused
	};
	const send = (planId: string | null, occurrence: string, changedAt = '2026-12-26T05:00:00Z') => {
		const item: OutboxItem = {
			id: 'o1',
			action: planId ? 'put' : 'delete',
			sourceId: 'home',
			sourceUrl: 'https://p01-caldav.example.test/1234/calendars/home/',
			planId,
			key: planId ? null : KEY,
			etag: null,
			occurrence,
			changedAt,
			alertMinutes: null
		};
		return pushChange(item, dav, store, { timeZone: SYDNEY, now: NOW });
	};
	/** Somebody changes a day in Calendar, at `when`. */
	const editThere = (day: string, title: string, when: string) => {
		const [event] = calendar.events;
		const data = writeDay(event.data, day, fieldsOf(event.data, day, { title }), {
			timeZone: SYDNEY,
			now: new Date(when)
		});
		calendar.events = [{ ...event, etag: `theirs-${title}`, data }];
	};
	return { calendar, send, editThere, log, there: () => days(calendar.events[0].data) };
}

const plan = (id: string, day: string, title: string): PushPlan => ({
	id,
	...planFromEvent(readDay(file([]), day, { timeZone: SYDNEY })!),
	title,
	sourceUid: `pilates@${day}`,
	calendarHref: KEY
});

describe('pushing one day of a series', () => {
	it('sends two days one after the other, and a deleted one', async () => {
		const { send, there, log } = setUp({
			a: plan('a', FIRST, 'First'),
			b: plan('b', SECOND, 'Second')
		});
		expect(await send('a', FIRST)).toEqual({ kind: 'sent' });
		expect(await send('b', SECOND)).toEqual({ kind: 'sent' });
		expect(await send(null, THIRD)).toEqual({ kind: 'sent' });
		expect(there()).toEqual([
			'First 2027-01-05T20:00',
			'Second 2027-01-12T20:00',
			'Pilates 2027-01-26T20:00'
		]);
		expect(log).toEqual(['written', 'written', 'written']);
	});

	it('isn’t undone by a newer change to another day, and keeps that change', async () => {
		const { send, editThere, there, log } = setUp({ a: plan('a', FIRST, 'First') });
		editThere(THIRD, 'Theirs', '2026-12-26T05:30:00Z');
		expect(await send('a', FIRST)).toEqual({ kind: 'sent' });
		expect(there()).toEqual([
			'First 2027-01-05T20:00',
			'Pilates 2027-01-12T20:00',
			'Theirs 2027-01-19T20:00',
			'Pilates 2027-01-26T20:00'
		]);
		expect(log).toEqual(['reread null']);
	});

	it('gives way to a newer change to the same day, and wins over an older one', async () => {
		const newer = setUp({ a: plan('a', FIRST, 'First') });
		newer.editThere(FIRST, 'Theirs', '2026-12-26T05:30:00Z');
		expect(await newer.send('a', FIRST)).toEqual({ kind: 'kept-theirs' });
		expect(newer.there()[0]).toBe('Theirs 2027-01-05T20:00');
		expect(newer.log).toEqual(['reread edit']);

		const older = setUp({ a: plan('a', FIRST, 'First') });
		older.editThere(FIRST, 'Theirs', '2026-12-26T04:30:00Z');
		expect(await older.send('a', FIRST)).toEqual({ kind: 'sent' });
		expect(older.there()[0]).toBe('First 2027-01-05T20:00');
	});

	it('weighs a second waiting day against its own change in Calendar after a clash', async () => {
		const { send, editThere, there, log } = setUp({
			a: plan('a', FIRST, 'First'),
			b: plan('b', SECOND, 'Second')
		});
		editThere(SECOND, 'Theirs', '2026-12-26T05:30:00Z');
		expect(await send('a', FIRST)).toEqual({ kind: 'sent' });
		expect(await send('b', SECOND)).toEqual({ kind: 'kept-theirs' });
		expect(there().slice(0, 2)).toEqual(['First 2027-01-05T20:00', 'Theirs 2027-01-12T20:00']);
		expect(log).toEqual(['reread null', 'reread edit']);
	});

	it('leaves a day changed in Calendar after it was deleted here, or a series that’s gone', async () => {
		const { calendar, send, editThere, there, log } = setUp({ a: plan('a', FIRST, 'First') });
		editThere(FIRST, 'Theirs', '2026-12-26T05:30:00Z');
		expect(await send(null, FIRST)).toEqual({ kind: 'kept-theirs' });
		expect(there()).toHaveLength(4);
		expect(log).toEqual(['reread delete']);
		calendar.events = [];
		expect(await send('a', FIRST)).toEqual({ kind: 'gone' });
	});
});
