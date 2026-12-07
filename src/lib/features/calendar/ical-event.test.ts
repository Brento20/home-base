import ICAL from 'ical.js';
import { describe, expect, it } from 'vitest';
import {
	readEvent,
	readOccurrences,
	vtimezone,
	writeEvent,
	type EventFields
} from './ical-event.js';

const SYDNEY = 'Australia/Sydney';
const NOW = new Date('2026-12-07T06:00:00Z');

const plan = (overrides: Partial<EventFields> = {}): EventFields => ({
	uid: 'plan-1@home-base',
	title: 'Dinner at Sam’s',
	notes: '',
	location: '',
	startsAt: '2027-04-03T14:30:00.000Z', // 1:30am AEDT, Sunday 4 April 2027
	endsAt: '2027-04-03T17:30:00.000Z', // 3:30am AEST, after the clocks go back
	allDay: false,
	...overrides
});

const lines = (file: string) => file.split('\r\n');
const unfold = (file: string) => file.replace(/\r\n[ \t]/g, '');
const eventOf = (file: string) =>
	new ICAL.Component(ICAL.parse(file)).getFirstSubcomponent('vevent')!;

/** An event as iPhone's Calendar writes it, with the fields seen in your real calendars. */
const APPLE = [
	'BEGIN:VCALENDAR',
	'CALSCALE:GREGORIAN',
	'PRODID:-//Apple Inc.//iOS 18.5//EN',
	'VERSION:2.0',
	'BEGIN:VTIMEZONE',
	'TZID:Australia/Sydney',
	'BEGIN:DAYLIGHT',
	'DTSTART:20081005T020000',
	'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU',
	'TZNAME:AEDT',
	'TZOFFSETFROM:+1000',
	'TZOFFSETTO:+1100',
	'END:DAYLIGHT',
	'BEGIN:STANDARD',
	'DTSTART:20080406T030000',
	'RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU',
	'TZNAME:AEST',
	'TZOFFSETFROM:+1100',
	'TZOFFSETTO:+1000',
	'END:STANDARD',
	'END:VTIMEZONE',
	'BEGIN:VEVENT',
	'CREATED:20261120T010203Z',
	'DTEND;TZID=Australia/Sydney:20261212T210000',
	'DTSTAMP:20261120T010203Z',
	'DTSTART;TZID=Australia/Sydney:20261212T190000',
	'LAST-MODIFIED:20261120T010203Z',
	'LOCATION:Bar Nina\\n1 Stanley St\\, Darlinghurst NSW 2010',
	'RELATED-TO:9A8B7C6D-0000-4000-8000-000000000001',
	'SEQUENCE:2',
	'SUMMARY:Sam’s birthday drinks',
	'TRANSP:OPAQUE',
	'UID:5F0E8A4C-1234-4ABC-9DEF-0123456789AB',
	'URL;VALUE=URI:https://example.com/booking',
	'X-APPLE-CREATOR-IDENTITY:com.apple.mobilecal',
	'X-APPLE-CREATOR-TEAM-IDENTITY:0000000000',
	'X-APPLE-STRUCTURED-LOCATION;VALUE=URI;X-ADDRESS="1 Stanley St, Darlinghurst NSW 2010";X-APPLE-RADIUS=70;X-TITLE="Bar Nina":geo:-33.877,151.218',
	'CLASS:PUBLIC',
	'BEGIN:VALARM',
	'ACTION:DISPLAY',
	'DESCRIPTION:Reminder',
	'TRIGGER:-PT1H',
	'UID:A1B2C3D4-0000-4000-8000-000000000002',
	'X-WR-ALARMUID:A1B2C3D4-0000-4000-8000-000000000002',
	'END:VALARM',
	'END:VEVENT',
	'END:VCALENDAR',
	''
].join('\r\n');

describe('writing a plan for Apple Calendar', () => {
	it('carries everything Apple expects, in the home’s zone', () => {
		const file = writeEvent(
			plan({ location: 'Newtown', notes: 'Bring a plate', url: 'https://hb/plans/1' }),
			{
				timeZone: SYDNEY,
				now: NOW
			}
		);
		const flat = unfold(file);
		for (const line of [
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'UID:plan-1@home-base',
			'DTSTAMP:20261207T060000Z',
			'CREATED:20261207T060000Z',
			'LAST-MODIFIED:20261207T060000Z',
			'SEQUENCE:0',
			'SUMMARY:Dinner at Sam’s',
			'DTSTART;TZID=Australia/Sydney:20270404T013000',
			'DTEND;TZID=Australia/Sydney:20270404T033000',
			'LOCATION:Newtown',
			'DESCRIPTION:Bring a plate',
			'URL:https://hb/plans/1',
			'TRANSP:OPAQUE',
			'BEGIN:VTIMEZONE',
			'TZID:Australia/Sydney'
		]) {
			expect(flat).toContain(line);
		}
		expect(file).not.toMatch(/ATTENDEE|ORGANIZER/);
		expect(file.endsWith('\r\n')).toBe(true);
		expect(file).not.toMatch(/[^\r]\n/);
	});

	it('reads back as the same plan, across the clock change', () => {
		const fields = plan({
			notes: 'Line one\nLine two; with, punctuation \\ and “quotes” 🎉',
			location: 'Bar Nina, Darlinghurst'
		});
		expect(
			readEvent(writeEvent(fields, { timeZone: SYDNEY, now: NOW }), { timeZone: SYDNEY })
		).toMatchObject({
			...fields,
			repeats: false,
			cancelled: false,
			sequence: 0
		});
	});

	it('writes one all-day day with the end as the day after, and reads no end back', () => {
		const fields = plan({ allDay: true, startsAt: '2026-12-31T13:00:00.000Z', endsAt: null }); // 1 Jan 2027
		const file = writeEvent(fields, { timeZone: SYDNEY, now: NOW });
		expect(file).toContain('DTSTART;VALUE=DATE:20270101');
		expect(file).toContain('DTEND;VALUE=DATE:20270102');
		expect(file).toContain('TRANSP:TRANSPARENT');
		expect(file).not.toContain('VTIMEZONE');
		expect(readEvent(file, { timeZone: SYDNEY })).toMatchObject({
			allDay: true,
			startsAt: fields.startsAt,
			endsAt: null
		});
	});

	it('writes several all-day days ending the day after the last', () => {
		// 1 and 2 January: home base stores the end as midnight starting 3 January.
		const fields = plan({
			allDay: true,
			startsAt: '2026-12-31T13:00:00.000Z',
			endsAt: '2027-01-02T13:00:00.000Z'
		});
		const file = writeEvent(fields, { timeZone: SYDNEY, now: NOW });
		expect(file).toContain('DTSTART;VALUE=DATE:20270101');
		expect(file).toContain('DTEND;VALUE=DATE:20270103');
		expect(readEvent(file, { timeZone: SYDNEY })).toMatchObject({
			startsAt: fields.startsAt,
			endsAt: fields.endsAt
		});
	});

	it('shows a plan with no end as an hour, and reads it back with no end', () => {
		const fields = plan({ endsAt: null });
		const file = writeEvent(fields, { timeZone: SYDNEY, now: NOW });
		expect(unfold(file)).toContain('DTEND;TZID=Australia/Sydney:20270404T023000');
		expect(file).toContain('X-HOME-BASE-NO-END:TRUE');
		expect(readEvent(file, { timeZone: SYDNEY })?.endsAt).toBeNull();
	});

	it('folds long lines so none runs past 75 bytes and a word', () => {
		const file = writeEvent(plan({ notes: 'ā'.repeat(300) }), { timeZone: SYDNEY, now: NOW });
		for (const line of lines(file))
			expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(76);
		expect(readEvent(file, { timeZone: SYDNEY })?.notes).toBe('ā'.repeat(300));
	});

	it('works for homes in other zones, with and without daylight saving', () => {
		for (const [zone, startsAt, local] of [
			['Australia/Brisbane', '2027-04-03T15:30:00.000Z', '20270404T013000'],
			['America/New_York', '2027-03-14T06:30:00.000Z', '20270314T013000'],
			['Europe/London', '2027-10-31T00:30:00.000Z', '20271031T013000']
		]) {
			const fields = plan({ startsAt, endsAt: null });
			const file = writeEvent(fields, { timeZone: zone, now: NOW });
			expect(unfold(file)).toContain(`DTSTART;TZID=${zone}:${local}`);
			expect(readEvent(file, { timeZone: zone })?.startsAt).toBe(startsAt);
		}
	});
});

describe('the time zone written into the file', () => {
	it('marks every clock change at the right instant, for zones with and without daylight saving', () => {
		const formats = new Map<string, Intl.DateTimeFormat>();
		const offset = (at: number, zone: string) => {
			if (!formats.has(zone))
				formats.set(
					zone,
					new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
				);
			const part = formats
				.get(zone)!
				.formatToParts(new Date(at))
				.find((p) => p.type === 'timeZoneName')!.value;
			const match = part.match(/GMT([+-])(\d{2}):?(\d{2})?/);
			return match
				? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] ?? 0))
				: 0;
		};
		for (const zone of [
			'Australia/Sydney',
			'Australia/Brisbane',
			'Australia/Adelaide',
			'America/New_York',
			'Europe/London',
			'Pacific/Auckland'
		]) {
			const parts = vtimezone(zone, 2026, 2028).getAllSubcomponents();
			const [first, ...changes] = parts;
			const minutes = (value: unknown) => (value as ICAL.UtcOffset).toSeconds() / 60;
			expect(minutes(first.getFirstPropertyValue('tzoffsetto')), zone).toBe(
				offset(Date.UTC(2026, 0, 1), zone)
			);
			// Every change Intl knows about in the range, found hour by hour.
			let expected = 0;
			for (let at = Date.UTC(2026, 0, 1); at < Date.UTC(2029, 0, 1); at += 3_600_000) {
				if (offset(at, zone) !== offset(at - 3_600_000, zone)) expected += 1;
			}
			expect(changes, zone).toHaveLength(expected);
			for (const change of changes) {
				const local = change.getFirstPropertyValue('dtstart') as ICAL.Time;
				const from = minutes(change.getFirstPropertyValue('tzoffsetfrom'));
				const to = minutes(change.getFirstPropertyValue('tzoffsetto'));
				const at =
					Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute) -
					from * 60_000;
				expect(offset(at - 60_000, zone), `${zone} before ${local}`).toBe(from);
				expect(offset(at, zone), `${zone} at ${local}`).toBe(to);
				expect(change.name).toBe(to > from ? 'daylight' : 'standard');
			}
		}
	});

	it('names Sydney’s seasons', () => {
		const file = new ICAL.Component(['vcalendar', [], []]);
		file.addSubcomponent(vtimezone(SYDNEY, 2027, 2027));
		const text = unfold(file.toString());
		expect(text).toContain('TZNAME:AEDT');
		expect(text).toContain('TZNAME:AEST');
		expect(text).toContain('DTSTART:20270404T030000');
		expect(text).toContain('DTSTART:20271003T020000');
	});
});

describe('reading what Apple wrote', () => {
	it('reads Apple’s event, its zone, place, link and pin', () => {
		expect(readEvent(APPLE, { timeZone: SYDNEY })).toEqual({
			uid: '5F0E8A4C-1234-4ABC-9DEF-0123456789AB',
			title: 'Sam’s birthday drinks',
			notes: '',
			location: 'Bar Nina\n1 Stanley St, Darlinghurst NSW 2010',
			url: 'https://example.com/booking',
			startsAt: '2026-12-12T08:00:00.000Z',
			endsAt: '2026-12-12T10:00:00.000Z',
			allDay: false,
			repeats: false,
			cancelled: false,
			sequence: 2,
			pinned: true,
			lastModified: '2026-11-20T01:02:03.000Z'
		});
	});

	it('reads UTC, floating, unnamed-zone and duration times', () => {
		const one = (lines: string[]) =>
			[
				'BEGIN:VCALENDAR',
				'VERSION:2.0',
				'BEGIN:VEVENT',
				'UID:x',
				'SUMMARY:x',
				...lines,
				'END:VEVENT',
				'END:VCALENDAR'
			].join('\r\n');
		expect(
			readEvent(one(['DTSTART:20261212T080000Z', 'DURATION:PT90M']), { timeZone: SYDNEY })
		).toMatchObject({
			startsAt: '2026-12-12T08:00:00.000Z',
			endsAt: '2026-12-12T09:30:00.000Z'
		});
		// Floating: the home's time.
		expect(readEvent(one(['DTSTART:20261212T190000']), { timeZone: SYDNEY })?.startsAt).toBe(
			'2026-12-12T08:00:00.000Z'
		);
		// A zone named but not described in the file.
		expect(
			readEvent(one(['DTSTART;TZID=Europe/London:20261212T190000']), { timeZone: SYDNEY })?.startsAt
		).toBe('2026-12-12T19:00:00.000Z');
	});

	it('reads an empty link as no link', () => {
		const empty = APPLE.replace('URL;VALUE=URI:https://example.com/booking', 'URL;VALUE=URI:');
		expect(readEvent(empty, { timeZone: SYDNEY })?.url).toBeNull();
		const fields = { ...readEvent(empty, { timeZone: SYDNEY })! } as EventFields;
		expect(writeEvent(fields, { timeZone: SYDNEY, original: empty, now: NOW })).toBe(empty);
	});

	it('keeps lines ical.js would rewrite differently, untouched, when another field changes', () => {
		// Parameters in an order and quoting ical.js wouldn't write back the same way.
		const odd = APPLE.replace(
			/X-APPLE-STRUCTURED-LOCATION[^\r]*/,
			'X-APPLE-STRUCTURED-LOCATION;X-TITLE=Bar Nina;VALUE=URI;X-APPLE-RADIUS=70;X-ADDRESS=1 Stanley St\\, Darlinghurst:geo:-33.877,151.218'
		);
		const file = writeEvent(
			{ ...(readEvent(odd, { timeZone: SYDNEY })! as EventFields), title: 'New' },
			{
				timeZone: SYDNEY,
				original: odd,
				now: NOW
			}
		);
		expect(file).toContain(odd.match(/X-APPLE-STRUCTURED-LOCATION[^\r]*/)![0]);
		expect(
			file.replace(/SUMMARY:[^\r]*\r\n/, '').replace(/(LAST-MODIFIED|DTSTAMP):[^\r]*\r\n/g, '')
		).toBe(
			odd.replace(/SUMMARY:[^\r]*\r\n/, '').replace(/(LAST-MODIFIED|DTSTAMP):[^\r]*\r\n/g, '')
		);
	});

	it('notices repeats and cancellations, and skips files that aren’t calendars', () => {
		const repeating = APPLE.replace('SEQUENCE:2', 'SEQUENCE:2\r\nRRULE:FREQ=WEEKLY');
		expect(readEvent(repeating, { timeZone: SYDNEY })?.repeats).toBe(true);
		expect(
			readEvent(APPLE.replace('TRANSP:OPAQUE', 'STATUS:CANCELLED'), { timeZone: SYDNEY })?.cancelled
		).toBe(true);
		expect(readEvent('not a calendar', { timeZone: SYDNEY })).toBeNull();
	});
});

describe('changing an event Apple wrote', () => {
	const current = () => {
		const read = readEvent(APPLE, { timeZone: SYDNEY })!;
		return { ...read } as EventFields;
	};

	it('gives back the original, byte for byte, when nothing changed', () => {
		expect(writeEvent(current(), { timeZone: SYDNEY, original: APPLE, now: NOW })).toBe(APPLE);
		// A link it doesn't manage is left alone too.
		expect(
			writeEvent({ ...current(), url: undefined }, { timeZone: SYDNEY, original: APPLE, now: NOW })
		).toBe(APPLE);
	});

	it('changes only the title, keeping the alert, pin, link and Apple’s own fields', () => {
		const file = writeEvent(
			{ ...current(), title: 'Sam’s 30th' },
			{ timeZone: SYDNEY, original: APPLE, now: NOW }
		);
		const before = eventOf(APPLE);
		const after = eventOf(file);
		expect(after.getFirstPropertyValue('summary')).toBe('Sam’s 30th');
		for (const name of [
			'uid',
			'created',
			'dtstart',
			'dtend',
			'location',
			'url',
			'related-to',
			'class',
			'transp',
			'x-apple-structured-location',
			'x-apple-creator-identity',
			'x-apple-creator-team-identity',
			'sequence'
		]) {
			expect(String(after.getFirstPropertyValue(name)), name).toBe(
				String(before.getFirstPropertyValue(name))
			);
		}
		expect(after.getAllSubcomponents('valarm')).toHaveLength(1);
		expect(String(after.getFirstPropertyValue('last-modified'))).toBe('2026-12-07T06:00:00Z');
		expect(after.getFirstPropertyValue('sequence')).toBe(2);
	});

	it('drops the map pin when the place changes, since it pointed at the old one', () => {
		const file = writeEvent(
			{ ...current(), location: 'Newtown' },
			{ timeZone: SYDNEY, original: APPLE, now: NOW }
		);
		const after = eventOf(file);
		expect(after.getFirstPropertyValue('location')).toBe('Newtown');
		expect(after.hasProperty('x-apple-structured-location')).toBe(false);
	});

	it('moves the time in the home’s zone and counts it as a new version', () => {
		const file = writeEvent(
			{ ...current(), startsAt: '2026-12-13T08:00:00.000Z', endsAt: '2026-12-13T11:00:00.000Z' },
			{ timeZone: SYDNEY, original: APPLE, now: NOW }
		);
		const flat = unfold(file);
		expect(flat).toContain('DTSTART;TZID=Australia/Sydney:20261213T190000');
		expect(flat).toContain('DTEND;TZID=Australia/Sydney:20261213T220000');
		expect(eventOf(file).getFirstPropertyValue('sequence')).toBe(3);
		expect(eventOf(file).getAllSubcomponents('valarm')).toHaveLength(1);
		// Apple's own description of Sydney stays; no second one is added.
		expect(file.match(/BEGIN:VTIMEZONE/g)).toHaveLength(1);
		expect(readEvent(file, { timeZone: SYDNEY })).toMatchObject({
			startsAt: '2026-12-13T08:00:00.000Z',
			endsAt: '2026-12-13T11:00:00.000Z'
		});
	});

	it('turns a timed event all-day and back', () => {
		const allDay = writeEvent(
			{ ...current(), allDay: true, startsAt: '2026-12-11T13:00:00.000Z', endsAt: null },
			{ timeZone: SYDNEY, original: APPLE, now: NOW }
		);
		expect(allDay).toContain('DTSTART;VALUE=DATE:20261212');
		expect(allDay).toContain('DTEND;VALUE=DATE:20261213');
		const timed = writeEvent(current(), { timeZone: SYDNEY, original: allDay, now: NOW });
		expect(readEvent(timed, { timeZone: SYDNEY })).toMatchObject({
			allDay: false,
			startsAt: '2026-12-12T08:00:00.000Z',
			endsAt: '2026-12-12T10:00:00.000Z'
		});
	});
});

describe('readOccurrences', () => {
	const series = (extra: string[] = [], exceptions: string[][] = []) =>
		[
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'BEGIN:VEVENT',
			'UID:gym-1',
			'DTSTART;TZID=Australia/Sydney:20260930T090000',
			'DTEND;TZID=Australia/Sydney:20260930T100000',
			'RRULE:FREQ=WEEKLY;COUNT=6',
			'SUMMARY:Gym',
			...extra,
			'END:VEVENT',
			...exceptions.flatMap((lines) => ['BEGIN:VEVENT', 'UID:gym-1', ...lines, 'END:VEVENT']),
			'END:VCALENDAR',
			''
		].join('\r\n');
	const all = { timeZone: SYDNEY, from: Date.parse('2026-09-01'), until: Date.parse('2027-01-01') };

	it('gives each day of a series at the same wall-clock time across daylight saving', () => {
		const days = readOccurrences(series(), all);
		expect(days.map((day) => day.occurrence)).toEqual([
			'2026-09-30T09:00:00',
			'2026-10-07T09:00:00',
			'2026-10-14T09:00:00',
			'2026-10-21T09:00:00',
			'2026-10-28T09:00:00',
			'2026-11-04T09:00:00'
		]);
		// 9am AEST (UTC+10), then 9am AEDT (UTC+11) after 4 October.
		expect(days[0].startsAt).toBe('2026-09-29T23:00:00.000Z');
		expect(days[0].endsAt).toBe('2026-09-30T00:00:00.000Z');
		expect(days[1].startsAt).toBe('2026-10-06T22:00:00.000Z');
		expect(days[1].endsAt).toBe('2026-10-06T23:00:00.000Z');
		expect(days.every((day) => day.repeats && day.title === 'Gym')).toBe(true);
	});

	it('skips removed days and uses changed ones as they are', () => {
		const days = readOccurrences(
			series(
				['EXDATE;TZID=Australia/Sydney:20261014T090000'],
				[
					[
						'RECURRENCE-ID;TZID=Australia/Sydney:20261021T090000',
						'DTSTART;TZID=Australia/Sydney:20261021T110000',
						'DTEND;TZID=Australia/Sydney:20261021T120000',
						'SUMMARY:Gym, later'
					],
					[
						'RECURRENCE-ID;TZID=Australia/Sydney:20261028T090000',
						'DTSTART;TZID=Australia/Sydney:20261028T090000',
						'DTEND;TZID=Australia/Sydney:20261028T100000',
						'STATUS:CANCELLED',
						'SUMMARY:Gym'
					]
				]
			),
			all
		);
		expect(days.map((day) => day.occurrence)).toEqual([
			'2026-09-30T09:00:00',
			'2026-10-07T09:00:00',
			'2026-10-21T09:00:00',
			'2026-11-04T09:00:00'
		]);
		const moved = days[2];
		expect(moved.title).toBe('Gym, later');
		expect(moved.startsAt).toBe('2026-10-21T00:00:00.000Z');
	});

	it('keeps to the window, and an endless series ends there', () => {
		const days = readOccurrences(series().replace('COUNT=6', 'INTERVAL=1'), {
			timeZone: SYDNEY,
			from: Date.parse('2026-10-15T00:00:00Z'),
			until: Date.parse('2026-11-01T00:00:00Z')
		});
		expect(days.map((day) => day.occurrence)).toEqual([
			'2026-10-21T09:00:00',
			'2026-10-28T09:00:00'
		]);
	});

	it('gives a one-off event once, and nothing for a cancelled one or one outside the window', () => {
		expect(readOccurrences(APPLE, { ...all, until: Date.parse('2030-01-01') })).toHaveLength(1);
		expect(readOccurrences(APPLE, { ...all, until: Date.parse('2030-01-01') })[0].occurrence).toBe(
			''
		);
		expect(
			readOccurrences(APPLE.replace('END:VEVENT', 'STATUS:CANCELLED\r\nEND:VEVENT'), {
				...all,
				until: Date.parse('2030-01-01')
			})
		).toEqual([]);
		expect(
			readOccurrences(APPLE, {
				...all,
				from: Date.parse('2031-01-01'),
				until: Date.parse('2032-01-01')
			})
		).toEqual([]);
	});

	it('finds the window’s days of a series that began years ago, quickly', () => {
		const old = (start: string, rule: string, extra: string[] = []) =>
			series()
				.replace('20260930T090000', start)
				.replace('20260930T100000', start.replace('T09', 'T10'))
				.replace('RRULE:FREQ=WEEKLY;COUNT=6', `RRULE:${rule}`)
				.replace('SUMMARY:Gym', ['SUMMARY:Gym', ...extra].join('\r\n'));
		const window = {
			timeZone: SYDNEY,
			from: Date.parse('2026-11-30T00:00:00Z'),
			until: Date.parse('2026-12-14T00:00:00Z')
		};
		const started = performance.now();
		const daily = readOccurrences(old('20210104T090000', 'FREQ=DAILY'), window);
		expect(daily).toHaveLength(14);
		// 9 am on 30 November in Sydney is still the 29th in UTC, before the window.
		expect(daily[0].occurrence).toBe('2026-12-01T09:00:00');
		// Every other week on Tuesdays and Thursdays since 2019, still on its own weeks.
		const fortnightly = readOccurrences(
			old('20190101T090000', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH', [
				'EXDATE;TZID=Australia/Sydney:20261210T090000'
			]),
			window
		);
		expect(fortnightly.map((day) => day.occurrence)).toEqual(['2026-12-08T09:00:00']);
		expect(performance.now() - started).toBeLessThan(200);
	});

	it('repeats all-day events by date', () => {
		const birthday = [
			'BEGIN:VCALENDAR',
			'BEGIN:VEVENT',
			'UID:bday',
			'DTSTART;VALUE=DATE:20261201',
			'DTEND;VALUE=DATE:20261202',
			'RRULE:FREQ=YEARLY',
			'SUMMARY:Sam’s birthday',
			'END:VEVENT',
			'END:VCALENDAR',
			''
		].join('\r\n');
		const days = readOccurrences(birthday, {
			timeZone: SYDNEY,
			from: Date.parse('2026-11-01'),
			until: Date.parse('2028-01-01')
		});
		expect(days.map((day) => [day.occurrence, day.allDay, day.endsAt])).toEqual([
			['2026-12-01', true, null],
			['2027-12-01', true, null]
		]);
		expect(days[0].startsAt).toBe('2026-11-30T13:00:00.000Z'); // midnight AEDT
	});
});
