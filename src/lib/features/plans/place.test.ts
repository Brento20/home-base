import { describe, expect, it } from 'vitest';
import {
	directionsUrl,
	firstClash,
	hoursOn,
	leaveBy,
	mapsUrl,
	openNow,
	placeFacts,
	placeKey,
	stillMeans,
	telUrl,
	tidyPlace,
	type Place
} from './place.js';

const oysterRoom: Place = {
	name: 'The Oyster Room',
	address: '12 Crown St, Surry Hills NSW 2010',
	phone: '(02) 9000 1234',
	website: 'https://example.com/oyster-room',
	menu: 'https://example.com/oyster-room/menu',
	hours: [
		{ day: 5, opens: '17:30', closes: '23:00' },
		{ day: 6, opens: '12:00', closes: '15:00' },
		{ day: 6, opens: '17:30', closes: '01:00' }
	],
	source: 'example.com'
};

describe('tidyPlace', () => {
	it('keeps what a place should have, tidied', () => {
		expect(
			tidyPlace({
				name: '  The   Oyster Room ',
				address: '12 Crown St, Surry Hills',
				phone: '(02) 9000 1234',
				website: 'example.com/oyster-room',
				menu: '',
				hours: [{ day: 5, opens: '17:30', closes: '23:00' }],
				source: 'https://www.example.com/listing'
			})
		).toEqual({
			name: 'The Oyster Room',
			address: '12 Crown St, Surry Hills',
			phone: '(02) 9000 1234',
			website: 'https://example.com/oyster-room',
			menu: null,
			hours: [{ day: 5, opens: '17:30', closes: '23:00' }],
			source: 'example.com'
		});
	});

	it('drops anything it can’t trust', () => {
		const place = tidyPlace({
			name: 'Somewhere',
			phone: 'call us!',
			website: 'javascript:alert(1)',
			menu: 'http://192.168.0.1/menu',
			hours: [
				{ day: 9, opens: '17:00', closes: '22:00' },
				{ day: 1, opens: '5pm', closes: '22:00' },
				'nonsense'
			],
			source: 'not a site'
		});
		expect(place).toMatchObject({
			phone: null,
			website: null,
			menu: null,
			hours: [],
			source: null
		});
	});

	it('keeps a spot on the map only when it is one', () => {
		const spot = { latitude: -33.8939, longitude: 151.1916 };
		expect(tidyPlace({ name: 'Markets', point: spot })?.point).toEqual(spot);
		for (const point of [null, {}, { latitude: '1', longitude: 2 }, { latitude: 91, longitude: 0 }])
			expect(tidyPlace({ name: 'Markets', point })).not.toHaveProperty('point');
		expect(tidyPlace({ name: 'Markets', point: { latitude: 0, longitude: 0 } })?.point).toBe(
			undefined
		);
	});

	it('is null without a name', () => {
		expect(tidyPlace({ address: '12 Crown St' })).toBeNull();
		expect(tidyPlace(null)).toBeNull();
		expect(tidyPlace('The Oyster Room')).toBeNull();
	});
});

describe('maps links', () => {
	it('searches Google Maps for the place, or what was typed', () => {
		expect(mapsUrl(oysterRoom)).toBe(
			'https://www.google.com/maps/search/?api=1&query=The%20Oyster%20Room%2C%2012%20Crown%20St%2C%20Surry%20Hills%20NSW%202010'
		);
		expect(mapsUrl(null, 'Carriageworks')).toBe(
			'https://www.google.com/maps/search/?api=1&query=Carriageworks'
		);
		expect(mapsUrl(null, '  ')).toBeNull();
	});

	it('gives directions there', () => {
		expect(directionsUrl(null, 'Bondi Beach')).toBe(
			'https://www.google.com/maps/dir/?api=1&destination=Bondi%20Beach'
		);
	});

	it('dials the number as digits', () => {
		expect(telUrl('(02) 9000 1234')).toBe('tel:0290001234');
		expect(telUrl('+61 2 9000 1234')).toBe('tel:+61290001234');
	});
});

describe('hours', () => {
	it('says the hours on a day, or that it’s closed', () => {
		expect(hoursOn(oysterRoom, 5)).toBe('Open 5:30 pm to 11 pm on Fridays');
		expect(hoursOn(oysterRoom, 6)).toBe('Open midday to 3 pm and 5:30 pm to 1 am on Saturdays');
		expect(hoursOn(oysterRoom, 1)).toBe('Closed on Mondays');
		expect(hoursOn({ ...oysterRoom, hours: [] }, 1)).toBeNull();
	});

	it('knows whether it’s open now, past midnight too', () => {
		expect(openNow(oysterRoom, 5, '19:00')).toEqual({ open: true, until: '11 pm' });
		expect(openNow(oysterRoom, 5, '16:00')).toEqual({ open: false, opens: '5:30 pm' });
		expect(openNow(oysterRoom, 5, '23:30')).toEqual({ open: false, opens: null });
		// Saturday's late session runs into Sunday.
		expect(openNow(oysterRoom, 0, '00:30')).toEqual({ open: true, until: '1 am' });
		expect(openNow({ ...oysterRoom, hours: [] }, 5, '19:00')).toBeNull();
	});
});

describe('finding it again', () => {
	it('keys a search by its words', () => {
		expect(placeKey('  The Oyster-Room, Surry Hills! ')).toBe('the oyster room surry hills');
	});

	it('lets a found place go once Where says somewhere else', () => {
		expect(stillMeans('The Oyster Room, Surry Hills', oysterRoom)).toBe(true);
		expect(stillMeans('oyster room', oysterRoom)).toBe(true);
		expect(stillMeans('Fratelli Paradiso', oysterRoom)).toBe(false);
		expect(stillMeans('', oysterRoom)).toBe(false);
	});

	it('says what came with it', () => {
		expect(placeFacts(oysterRoom)).toBe('Phone, menu and hours');
		expect(placeFacts({ ...oysterRoom, phone: null, menu: null, hours: [] })).toBe('Website');
		expect(placeFacts({ ...oysterRoom, phone: null, menu: null, website: null, hours: [] })).toBe(
			''
		);
	});
});

describe('leaveBy', () => {
	it('leaves the drive and five spare minutes early, to the five minutes before', () => {
		const start = new Date('2026-12-20T08:00:00Z');
		// 22 minutes and 5 spare: 7:33, so 7:30.
		expect(leaveBy(start, 22).toISOString()).toBe('2026-12-20T07:30:00.000Z');
		expect(leaveBy(start, 25).toISOString()).toBe('2026-12-20T07:30:00.000Z');
		expect(leaveBy(start, 26).toISOString()).toBe('2026-12-20T07:25:00.000Z');
	});
});

describe('firstClash', () => {
	const at = (time: string) => Date.parse(`2026-12-20T${time}:00Z`);
	const plans = [
		{ id: 'birthday', startsAt: '2026-12-20T00:00:00Z', endsAt: null, allDay: true },
		{ id: 'trivia', startsAt: '2026-12-20T09:30:00Z', endsAt: null, allDay: false },
		{ id: 'lunch', startsAt: '2026-12-20T02:00:00Z', endsAt: '2026-12-20T04:00:00Z', allDay: false }
	];

	it('finds a plan at the same time, taking two hours when there’s no end', () => {
		expect(firstClash(plans, at('10:30'), null)?.id).toBe('trivia');
		expect(firstClash(plans, at('08:00'), at('09:45'))?.id).toBe('trivia');
		expect(firstClash(plans, at('03:00'), null)?.id).toBe('lunch');
	});

	it('skips all-day plans, the plan itself, and times that only touch', () => {
		expect(firstClash(plans, at('06:00'), at('07:00'))).toBeNull();
		expect(firstClash(plans, at('04:00'), at('05:00'))).toBeNull();
		expect(firstClash(plans, at('10:00'), null, 'trivia')).toBeNull();
	});
});
