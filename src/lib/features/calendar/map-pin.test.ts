import { describe, expect, it } from 'vitest';
import type { Place } from '#lib/features/plans/place.js';
import { readEvent, writeEvent, type EventFields } from './ical-event.js';
import { pinOf } from './plan-fields.js';

const SYDNEY = 'Australia/Sydney';
const NOW = new Date('2026-12-07T06:00:00Z');
const place = {
	name: 'Carriageworks Farmers Market',
	address: '245 Wilson St, Eveleigh NSW 2015',
	point: { latitude: -33.8939, longitude: 151.1916 }
} as Place;
const pin = pinOf(place, 'Carriageworks')!;

const event: EventFields = {
	uid: 'plan-1@home-base',
	title: 'Markets',
	notes: '',
	location: 'Carriageworks',
	startsAt: '2026-12-12T22:00:00.000Z',
	endsAt: null,
	allDay: false
};
const write = (fields: EventFields, original?: string) =>
	writeEvent(fields, { timeZone: SYDNEY, now: NOW, original });
const pins = (file: string) =>
	file
		.replace(/\r\n[ \t]/g, '')
		.split('\r\n')
		.filter((line) => line.startsWith('X-APPLE-STRUCTURED-LOCATION'));

describe('map pins', () => {
	it('go only while the location still means the place', () => {
		expect(pin).toEqual({ address: place.address, ...place.point });
		expect(pinOf(place, 'Newtown')).toBeNull();
		expect(pinOf({ ...place, point: null }, 'Carriageworks')).toBeNull();
		expect(pinOf(null, 'Carriageworks')).toBeNull();
	});

	it('are written as Apple writes them, whatever the names hold', () => {
		const [line] = pins(write({ ...event, location: 'The "Works"\nEveleigh', pin }));
		expect(line).toMatch(/X-TITLE="?The ’Works’ Eveleigh"?[;:]/);
		expect(line).toContain('X-ADDRESS="245 Wilson St, Eveleigh NSW 2015"');
		expect(line).toContain('VALUE=URI');
		expect(line.endsWith(':geo:-33.8939,151.1916')).toBe(true);
		expect(readEvent(write({ ...event, pin }), { timeZone: SYDNEY })).toMatchObject({
			pinned: true,
			location: 'Carriageworks'
		});
	});

	it('move with the place, and are added once to an event without one', () => {
		const plain = write(event);
		expect(pins(plain)).toEqual([]);
		const added = write({ ...event, pin }, plain);
		expect(pins(added)).toHaveLength(1);
		expect(write({ ...event, pin }, added)).toBe(added);
		const moved = write(
			{
				...event,
				location: 'Bondi',
				pin: { address: '1 Campbell Pde', latitude: -33.9, longitude: 151.3 }
			},
			added
		);
		expect(pins(moved)).toHaveLength(1);
		expect(pins(moved)[0]).toContain('geo:-33.9,151.3');
		expect(pins(write({ ...event, location: 'Newtown' }, added))).toEqual([]);
	});
});
