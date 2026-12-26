import { describe, expect, it } from 'vitest';
import { ALERTS, alertFrom, alertOffsets } from './alerts.js';
import { readEvent, writeEvent, type EventFields } from './ical-event.js';

const SYDNEY = 'Australia/Sydney';
const NOW = new Date('2026-12-07T06:00:00Z');

const timed: EventFields = {
	uid: 'plan-1@home-base',
	title: 'Dinner',
	notes: '',
	location: '',
	startsAt: '2026-12-12T08:00:00.000Z',
	endsAt: '2026-12-12T10:00:00.000Z',
	allDay: false
};
// Midnight in Sydney on the 12th.
const allDay = { ...timed, startsAt: '2026-12-11T13:00:00.000Z', endsAt: null, allDay: true };

const write = (fields: EventFields, minutes: number | null, original?: string) =>
	writeEvent(fields, { timeZone: SYDNEY, now: NOW, original, alert: alertOffsets(minutes) });
const triggers = (file: string) => file.match(/^TRIGGER.*$/gm)?.map((line) => line.trim()) ?? [];

describe('the default alert', () => {
	it('takes only the choices listed', () => {
		expect(alertFrom('')).toBeNull();
		for (const { minutes } of ALERTS) expect(alertFrom(String(minutes))).toBe(minutes);
		for (const typed of ['7', '-30', '030', 'soon']) expect(alertFrom(typed)).toBeUndefined();
	});

	it('is written into a new event, before a timed plan', () => {
		expect(triggers(write(timed, null))).toEqual([]);
		expect(triggers(write(timed, 0))).toEqual(['TRIGGER:PT0S']);
		expect(triggers(write(timed, 30))).toEqual(['TRIGGER:-PT30M']);
		expect(triggers(write(timed, 1440))).toEqual(['TRIGGER:-P1D']);
		expect(readEvent(write(timed, 30), { timeZone: SYDNEY })).toMatchObject(timed);
	});

	it('is at 9 am for an all-day plan, that day or the day before', () => {
		expect(triggers(write(allDay, 30))).toEqual(['TRIGGER:PT9H']);
		expect(triggers(write(allDay, 1440))).toEqual(['TRIGGER:-PT15H']);
	});

	it('leaves an existing event’s alerts alone', () => {
		const none = write(timed, null);
		expect(triggers(write({ ...timed, title: 'Lunch' }, 30, none))).toEqual([]);
		const early = write(timed, 60);
		const later = { ...timed, startsAt: '2026-12-12T09:00:00.000Z' };
		expect(triggers(write(later, 30, early))).toEqual(['TRIGGER:-PT1H']);
		// Unchanged is byte for byte the same, whatever the default is now.
		expect(write(timed, 30, early)).toBe(early);
	});

	it('follows a plan that turns all-day and back, unless someone chose their own', () => {
		const turned = write(allDay, 30, write(timed, 30));
		expect(triggers(turned)).toEqual(['TRIGGER:PT9H']);
		expect(turned.match(/BEGIN:VALARM/g)).toHaveLength(1);
		expect(triggers(write(timed, 30, turned))).toEqual(['TRIGGER:-PT30M']);
		expect(triggers(write(allDay, 30, write(timed, 120)))).toEqual(['TRIGGER:-PT2H']);
	});
});
