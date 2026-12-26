import { describe, expect, it } from 'vitest';
import { caldav } from './caldav.js';
import {
	isDinnerEvent,
	pushDinner,
	type Dinner,
	type DinnerItem,
	type DinnerStore
} from './dinner-push.js';
import { readEvent } from './ical-event.js';
import { STAND_IN_BASE, standIn, type StandInCalendar } from './stand-in.js';

const SYDNEY = 'Australia/Sydney';
const URL_ = 'https://p01-caldav.example.test/1234/calendars/dinners/';
const KEY = '/1234/calendars/dinners/dinner-t1.ics';
const OPTIONS = { timeZone: SYDNEY, now: new Date('2026-12-26T06:00:00Z') };

const laksa = (overrides: Partial<Dinner> = {}): Dinner => ({
	id: 't1',
	title: 'Chicken laksa',
	cook: 'Chris',
	dueOn: '2026-12-28',
	dueTime: '18:30',
	...overrides
});

const put: DinnerItem = { action: 'put', sourceUrl: URL_, taskId: 't1', key: null, etag: null };

function setUp(dinner: Dinner | null) {
	const calendar: StandInCalendar = { id: 'dinners', name: 'Dinners', ctag: 'c1', events: [] };
	const server = standIn([calendar]);
	const dav = caldav(
		{ appleId: 'b@example.com', password: server.password },
		server.fetch,
		STAND_IN_BASE
	);
	const files = new Map<string, { key: string; etag: string; ics: string }>();
	const home = { dinner };
	const store: DinnerStore = {
		dinner: async () => home.dinner,
		file: async (taskId) => files.get(taskId) ?? null,
		written: async (taskId, event) => {
			files.set(taskId, { key: event.key, etag: event.etag ?? '', ics: event.ics });
		},
		removed: async (key) => {
			for (const [id, file] of files) if (file.key === key) files.delete(id);
		}
	};
	const send = (item: DinnerItem = put) => pushDinner(item, dav, store, OPTIONS);
	const event = () => readEvent(calendar.events[0].data, { timeZone: SYDNEY })!;
	/** Somebody changes the event in Calendar. */
	const edit = (from: string, to: string) => {
		const [there] = calendar.events;
		expect(there.data).toContain(from);
		calendar.events = [{ ...there, etag: 'theirs', data: there.data.replace(from, to) }];
	};
	return { calendar, server, files, home, send, event, edit };
}

describe('pushDinner', () => {
	it('writes the dish, who’s cooking and an hour from the dinner’s time', async () => {
		const { send, event, files } = setUp(laksa());
		expect(await send()).toEqual({ kind: 'sent' });
		expect(event()).toMatchObject({
			uid: 'dinner-t1@home-base',
			title: 'Dinner: Chicken laksa (Chris cooking)',
			startsAt: '2026-12-28T07:30:00.000Z',
			endsAt: '2026-12-28T08:30:00.000Z',
			allDay: false
		});
		expect(files.get('t1')?.key).toBe(KEY);
	});

	it('is at 7 pm where the home is with no time set, and names nobody when nobody’s cooking', async () => {
		const { send, event } = setUp(laksa({ dueTime: null, cook: null, dueOn: '2026-07-01' }));
		await send();
		expect(event()).toMatchObject({
			title: 'Dinner: Chicken laksa',
			startsAt: '2026-07-01T09:00:00.000Z'
		});
	});

	it('moves the event with the dinner, and says nothing when nothing changed', async () => {
		const { send, event, home, server } = setUp(laksa());
		await send();
		expect(await send()).toEqual({ kind: 'unchanged' });
		expect(server.writes).toBe(1);
		home.dinner = laksa({ dueOn: '2026-12-29', cook: 'Brenton' });
		expect(await send()).toEqual({ kind: 'sent' });
		expect(event()).toMatchObject({
			title: 'Dinner: Chicken laksa (Brenton cooking)',
			startsAt: '2026-12-29T07:30:00.000Z',
			endsAt: '2026-12-29T08:30:00.000Z'
		});
	});

	it('wins over a change made in Calendar, keeping what isn’t its own', async () => {
		const { calendar, send, event, edit, home } = setUp(laksa());
		await send();
		edit(
			'SUMMARY:Dinner: Chicken laksa (Chris cooking)',
			'SUMMARY:Laksa!\r\nDESCRIPTION:Buy limes'
		);
		home.dinner = laksa({ dueTime: '20:00' });
		expect(await send()).toEqual({ kind: 'sent' });
		expect(calendar.events).toHaveLength(1);
		expect(event()).toMatchObject({
			title: 'Dinner: Chicken laksa (Chris cooking)',
			notes: 'Buy limes',
			startsAt: '2026-12-28T09:00:00.000Z'
		});
	});

	it('puts back an event deleted in Calendar once the dinner changes', async () => {
		const { calendar, send, home } = setUp(laksa());
		await send();
		calendar.events = [];
		home.dinner = laksa({ dueTime: '20:00' });
		expect(await send()).toEqual({ kind: 'sent' });
		expect(calendar.events).toHaveLength(1);
	});

	it('takes a skipped dinner out, even one changed in Calendar or already gone', async () => {
		const { calendar, files, send, edit } = setUp(laksa());
		const remove = (): DinnerItem => ({
			...put,
			action: 'delete',
			taskId: null,
			key: KEY,
			etag: 'dinner-t1.ics-1'
		});
		await send();
		edit('SUMMARY:Dinner', 'SUMMARY:Our dinner');
		expect(await send(remove())).toEqual({ kind: 'sent' });
		expect(calendar.events).toEqual([]);
		expect(files.size).toBe(0);
		expect(await send(remove())).toEqual({ kind: 'sent' });
	});

	it('does nothing for a dinner that’s gone, and reports iCloud being down', async () => {
		const { send, home, server } = setUp(null);
		expect(await send()).toEqual({ kind: 'gone' });
		home.dinner = laksa();
		server.down = 503;
		expect(await send()).toEqual({ kind: 'problem', problem: 'unreachable' });
	});

	it('knows its own events from plans and other people’s', () => {
		expect(isDinnerEvent('dinner-t1@home-base')).toBe(true);
		expect(isDinnerEvent('p1@home-base')).toBe(false);
		expect(isDinnerEvent('dinner-party@icloud.com')).toBe(false);
	});
});
