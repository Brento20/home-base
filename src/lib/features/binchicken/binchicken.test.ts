import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FOOD, foodOf, haulWords, tripWorth, worth, type FoodId } from './food.js';
import {
	cardWords,
	challengeLine,
	leaderOf,
	standingLine,
	verdict,
	withFinished,
	yourPick,
	type Day,
	type Go
} from './day.js';
import { readKept, readTally } from './phone.js';
import { mostIn, onTheRugs, picnicFor, picnicNumber, placeFor, possible } from './picnic.js';
import { PLACE_IDS, PLACES, type PlaceId } from './places.js';
import { found, PAGES, pageOf, postmark } from './scrapbook.js';
import { stampEdge } from './stamp-edge.js';

const dayAfter = (date: string, days: number) =>
	new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
const FIRST = '2026-12-24';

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

describe('a score that can be', () => {
	const trip = (dollars: number, best: number, kinds: FoodId[], left = 0) => ({
		dollars,
		best: best ? { dollars: best, kinds } : null,
		left
	});
	const four: FoodId[] = ['pav', 'pie', 'chips', 'prawn'];
	const worthOf = tripWorth(
		four.reduce((sum, id) => sum + foodOf(id).dollars, 0),
		4
	);

	it('lets a real one through', () => {
		expect(possible(trip(worthOf * 3, worthOf, four, 2), 30)).toBe(true);
		expect(possible(trip(0, 0, [], 4), 12)).toBe(true);
	});

	it('turns away the rest', () => {
		expect(possible(trip(worthOf + 1, worthOf + 1, four), 30), 'worth too much').toBe(false);
		expect(possible(trip(50, 0, []), 30), 'from nowhere').toBe(false);
		expect(possible(trip(mostIn(30) + 1, worthOf, four), 30), 'too much').toBe(false);
		expect(possible(trip(worthOf * 5, worthOf, four), 3), 'too quick').toBe(false);
		expect(possible(trip(2.5, 2.5, ['pie']), 30), 'cents').toBe(false);
	});
});

describe('who’s in front', () => {
	const go = (dollars: number, number: number): Go => ({
		id: `${number}`,
		number,
		finished: true,
		dollars,
		best: null,
		left: 0
	});
	const day = (mine: number[], theirs: number | null, date = '2027-01-05'): Day => ({
		date,
		place: 'paris',
		pickedBy: null,
		tomorrow: null,
		home: true,
		goes: mine.map((dollars, i) => go(dollars, i + 1)),
		standings: [
			...(theirs === null ? [] : [{ id: 'chris', best: theirs, goes: 1 }]),
			...(mine.length ? [{ id: 'me', best: Math.max(...mine), goes: mine.length }] : [])
		].sort((a, b) => b.best - a.best),
		stamps: {}
	});
	const line = (d: Day) => standingLine(d, 'me', () => 'Chris');

	it('says how you stand', () => {
		expect(line(day([], null))).toBeNull();
		expect(line(day([], 90))).toBe('Chris got away with $90. Beat that.');
		expect(line(day([40], 90))).toBe('You’re on $40. Chris’s in front on $90.');
		expect(line(day([120], 90))).toBe('You’re in front on $120.');
		expect(line(day([90], 90))).toContain('got there first');
		expect(line(day([120], null))).toBe('Your best today is $120.');
		expect(line(day([0], null))).toBe('Nothing in the bin yet today.');
	});

	it('counts a go before home base has', () => {
		const before = day([40, 0], 90);
		const tally = (dollars: number) => ({ dollars, best: null, left: 0 });
		expect(leaderOf(withFinished(before, 'me', '2', tally(90)))).toBe('chris');
		const after = withFinished(before, 'me', '2', tally(91));
		expect(leaderOf(after)).toBe('me');
		expect(after.standings).toHaveLength(2);
		expect(after.goes.map((go) => go.dollars)).toEqual([40, 91]);
	});

	it('knows what Today’s card is for', () => {
		const words = (d: Day) => cardWords(d, 'me', () => 'Chris');
		expect(words(day([], null))).toMatchObject({ action: 'Play', done: false });
		expect(words(day([], 90)).line).toBe('Chris’s in front on $90');
		expect(words(day([40, 95], 90))).toMatchObject({ line: '1 go left', action: 'Go 3' });
		const won = day([40, 95, 10], 90);
		expect(words(won)).toMatchObject({ action: 'Pick a place', done: false });
		expect(words({ ...won, tomorrow: { place: 'tokyo', by: 'me' } }).done).toBe(true);
		expect(words(day([40, 5, 10], 90))).toMatchObject({
			line: 'Chris’s in front on $90',
			done: true
		});
	});

	it('compares a challenge', () => {
		const from = {
			id: 'card',
			from: 'Sam',
			date: '2027-01-05',
			place: 'paris',
			dollars: 90
		} as const;
		expect(challengeLine({ ...from, goes: [] })).toBe('Sam got away with $90. Beat that.');
		expect(challengeLine({ ...from, goes: [go(40, 1)] })).toBe('You’re on $40. Sam got $90.');
		expect(challengeLine({ ...from, goes: [go(95, 1)] })).toContain('You’re in front');
		expect(verdict(90, 90, 'Sam')).toContain('level');
		expect(verdict(95, 90, 'Sam')).toBe('You got away with more than Sam.');
	});

	it('gives the pick to whoever’s in front once they’ve had their three', () => {
		expect(yourPick(day([10, 95, 20], 90), 'me')).toBe(true);
		expect(yourPick(day([10, 95], 90), 'me')).toBe(false);
		expect(yourPick(day([10, 20, 30], 90), 'me')).toBe(false);
		expect(yourPick(day([0, 0, 0], null), 'me')).toBe(false);
		expect(yourPick(day([10, 95, 20], 90, '2026-12-30'), 'me')).toBe(false);
	});
});

describe('what the phone keeps', () => {
	const unsent = {
		id: 'a',
		seconds: 12,
		tally: { dollars: 12, best: { dollars: 12, kinds: ['pie', 'chips'] as FoodId[] }, left: 2 }
	};

	it('reads back what it wrote', () => {
		const kept = { sound: false, unsent, toStick: 'paris' as const };
		expect(readKept(JSON.stringify(kept))).toEqual(kept);
	});

	it('leaves out anything odd', () => {
		const nothing = { sound: true, unsent: null, toStick: null };
		expect(readKept('{"toStick":"mars"}')).toEqual(nothing);
		expect(readKept(null)).toEqual(nothing);
		expect(readKept('not json')).toEqual(nothing);
		expect(readKept('null')).toEqual(nothing);
		expect(readKept('{"unsent":{"id":"a","seconds":3,"tally":{"dollars":-1,"left":0}}}')).toEqual(
			nothing
		);
		expect(readTally({ dollars: 3, left: 0, best: { dollars: 3, kinds: ['gold'] } })).toBeNull();
	});
});

describe('the scrapbook', () => {
	it('has one spot for every place', () => {
		const spots = PAGES.flatMap((page) => page.spots.map((spot) => spot.place));
		expect([...spots].sort()).toEqual(Object.keys(PLACES).sort());
		expect(pageOf('tokyo')).toBe(2);
	});

	it('counts what’s on a page, New Year’s Eve apart', () => {
		expect(found(PAGES[0], {})).toBe('0 of 6 found');
		expect(found(PAGES[2], { paris: 90 })).toBe('1 of 3 found');
		expect(found(PAGES[2], { paris: 90, eve: 12 })).toBe('1 of 3 found, and New Year’s Eve');
	});

	it('postmarks the day', () => {
		expect(postmark('2026-12-05')).toEqual(['5 DEC', '2026']);
	});

	it('cuts the same edge in the styles as in the book', () => {
		const file = readFileSync('src/lib/styles/stamp-edge.svg', 'utf8');
		expect(file).toContain(`"${stampEdge()}"`);
	});
});

it('has a picture for every food and a stamp and views for every place', () => {
	for (const id of Object.keys(FOOD) as FoodId[])
		expect(existsSync(`static/binchicken/food/${id}.webp`), id).toBe(true);
	for (const id of Object.keys(PLACES) as PlaceId[])
		for (const file of [`stamps/${id}`, `places/${id}`, `places/${id}-night`])
			expect(existsSync(`static/binchicken/${file}.webp`), file).toBe(true);
});
