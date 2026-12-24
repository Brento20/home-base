import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FOOD, foodOf, haulWords, tripWorth, worth, type FoodId } from './food.js';
import { bestOf, goesOn, readKept, withGo } from './phone.js';
import { GOES, onTheRugs, picnicFor, picnicNumber, placeFor } from './picnic.js';
import { PLACE_IDS, PLACES, type PlaceId } from './places.js';

const dayAfter = (date: string, days: number) =>
	new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
const FIRST = '2026-12-24';
const go = (dollars: number) => ({ dollars, best: null, left: 0 });

describe('the picnic', () => {
	it('is the same for everyone, all day', () => {
		expect(picnicFor('2027-03-04')).toEqual(picnicFor('2027-03-04'));
		expect(picnicNumber(FIRST)).toBe(1);
	});

	it('goes everywhere once in twelve days, except on New Year’s Eve', () => {
		const from = dayAfter(FIRST, 12);
		const places = Array.from({ length: 12 }, (_, i) => placeFor(dayAfter(from, i)));
		expect(new Set(places)).toEqual(new Set(PLACE_IDS));
		expect(placeFor('2026-12-31')).toBe('eve');
		expect(placeFor('2030-12-31')).toBe('eve');
		expect(PLACE_IDS).not.toContain('eve');
	});

	it('packs every ordinary food within two days', () => {
		const packed = new Set([0, 1].flatMap((i) => picnicFor(dayAfter(FIRST, i)).food));
		const local = new Set(PLACE_IDS.flatMap((id) => PLACES[id].food ?? []));
		expect([...packed].filter((id) => !local.has(id))).toHaveLength(13);
	});

	it('brings what the place is known for, dearest first', () => {
		const food = onTheRugs(picnicFor(FIRST, 'newyork'));
		expect(food).toEqual(expect.arrayContaining(['hotdog', 'pretzel', 'pizza', 'chips']));
		const dollars = food.map((id) => foodOf(id).dollars);
		expect(dollars).toEqual([...dollars].sort((a, b) => b - a));
	});

	it('only adds nuisances that make sense there, and always one where nothing else happens', () => {
		for (let i = 0; i < 60; i++) {
			const date = dayAfter(FIRST, i);
			expect(picnicFor(date, 'harbour').nuisance).not.toBeNull();
			expect(picnicFor(date, 'bondi').nuisance).not.toBe('sprinkler');
		}
	});
});

describe('the money', () => {
	it('pays a tenth more for everything after the first', () => {
		expect(tripWorth(10, 1)).toBe(10);
		expect(tripWorth(10, 4)).toBe(13);
	});

	it('melts an icy pole down to a dollar, and nothing else', () => {
		expect(worth('icy', 3)).toBe(FOOD.icy.dollars - 3);
		expect(worth('icy', 60)).toBe(1);
		expect(worth('pie', 60)).toBe(FOOD.pie.dollars);
	});

	it('names the best of a haul', () => {
		expect(haulWords([])).toBe('nothing');
		expect(haulWords(['pav'])).toBe(FOOD.pav.name);
		expect(haulWords(['chips', 'pav', 'chips'])).toBe(`${FOOD.pav.name} and 2 more`);
	});
});

describe('what the phone keeps', () => {
	const picnic = picnicFor(FIRST, 'paris');

	it('counts three goes, then no more', () => {
		let kept = readKept(null);
		for (const dollars of [40, 90, 60, 500]) kept = withGo(kept, picnic, go(dollars));
		expect(goesOn(kept, FIRST)).toHaveLength(GOES);
		expect(bestOf(goesOn(kept, FIRST))).toBe(90);
		expect(kept.stamps.paris).toBe(90);
	});

	it('starts again the next day, and never lowers a stamp', () => {
		const next = dayAfter(FIRST, 1);
		let kept = withGo(readKept(null), picnic, go(90));
		expect(goesOn(kept, next)).toEqual([]);
		kept = withGo(kept, picnicFor(next, 'paris'), go(20));
		expect(goesOn(kept, next)).toEqual([go(20)]);
		expect(kept.stamps.paris).toBe(90);
	});

	it('reads back what it wrote, and leaves out anything odd', () => {
		const kept = withGo(readKept(null), picnic, {
			dollars: 12,
			best: { dollars: 12, kinds: ['pie', 'chips'] },
			left: 2
		});
		expect(readKept(JSON.stringify(kept))).toEqual(kept);
		expect(readKept('not json').goes).toEqual([]);
		expect(readKept('null').sound).toBe(true);
		const odd = readKept(
			'{"date":4,"goes":[{"dollars":-1,"left":0},{"dollars":3,"left":0,"best":{"dollars":3,"kinds":["gold"]}}],"stamps":{"moon":9,"paris":"lots","tokyo":7}}'
		);
		expect(odd).toEqual({ date: '', goes: [go(3)], stamps: { tokyo: 7 }, sound: true });
	});
});

it('has a picture for every food and a stamp for every place', () => {
	for (const id of Object.keys(FOOD) as FoodId[])
		expect(existsSync(`static/binchicken/food/${id}.webp`), id).toBe(true);
	for (const id of Object.keys(PLACES) as PlaceId[])
		expect(existsSync(`static/binchicken/stamps/${id}.webp`), id).toBe(true);
});
