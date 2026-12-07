import { describe, expect, it } from 'vitest';
import type { ReadEvent } from './ical-event.js';
import { eventFromPlan, planFromEvent } from './plan-fields.js';

const event: ReadEvent = {
	uid: 'e1',
	title: '  Dinner ',
	notes: 'Booked for 4',
	location: 'Firedoor\n23-33 Mary St, Surry Hills',
	url: 'https://firedoor.example/booking',
	startsAt: '2026-12-12T08:00:00.000Z',
	endsAt: '2026-12-12T10:00:00.000Z',
	allDay: false,
	repeats: false,
	cancelled: false,
	sequence: 0,
	pinned: true,
	lastModified: null
};

describe('plan fields', () => {
	it('fit an event to a plan: link after the notes, the place on one line', () => {
		expect(planFromEvent(event)).toEqual({
			title: 'Dinner',
			notes: 'Booked for 4\n\nhttps://firedoor.example/booking',
			location: 'Firedoor, 23-33 Mary St, Surry Hills',
			startsAt: event.startsAt,
			endsAt: event.endsAt,
			allDay: false
		});
		expect(planFromEvent({ ...event, title: ' ', url: null, notes: '' }).title).toBe('Untitled');
	});

	it('write back only what changed, keeping the rest as the event has it', () => {
		const plan = { ...planFromEvent(event), title: 'Dinner at Firedoor' };
		expect(eventFromPlan(plan, 'x', event)).toEqual({
			uid: 'e1',
			title: 'Dinner at Firedoor',
			notes: 'Booked for 4',
			location: 'Firedoor\n23-33 Mary St, Surry Hills',
			startsAt: event.startsAt,
			endsAt: event.endsAt,
			allDay: false
		});
	});

	it('keep the link out of the notes when the notes change', () => {
		const plan = {
			...planFromEvent(event),
			notes: 'Booked for 6\n\nhttps://firedoor.example/booking'
		};
		expect(eventFromPlan(plan, 'x', event).notes).toBe('Booked for 6');
	});

	it('write a new place and new times as given', () => {
		const plan = {
			...planFromEvent(event),
			location: 'Bar Nina',
			startsAt: '2026-12-13T08:00:00.000Z',
			endsAt: null
		};
		expect(eventFromPlan(plan, 'x', event)).toMatchObject({
			location: 'Bar Nina',
			startsAt: '2026-12-13T08:00:00.000Z',
			endsAt: null
		});
	});

	it('write a plan made in home base as it is', () => {
		const plan = planFromEvent({ ...event, url: null, location: 'Home' });
		expect(eventFromPlan(plan, 'p1@home-base', null)).toEqual({ uid: 'p1@home-base', ...plan });
	});
});
