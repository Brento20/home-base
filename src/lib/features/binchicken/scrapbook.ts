/**
 * The stamp book's pages: which places are on each, and where everything's stuck. Positions are in
 * points on a page 390 wide (StampAlbum scales them to the phone), tilts in degrees.
 */
import type { Day } from './day.js';
import { PLACES, type PlaceId } from './places.js';

export interface Spot {
	place: PlaceId;
	x: number;
	y: number;
	tilt: number;
	tape: { colour: string; tilt: number };
}

/** A sheet of coloured card under the stamps. */
export interface Backing {
	x: number;
	y: number;
	width: number;
	height: number;
	tilt: number;
	colour: string;
}

export interface Page {
	title: string;
	backing: Backing[];
	spots: Spot[];
}

const SAGE = '#8fb7ac';
const CLAY = '#e2a48c';
const WATTLE = '#eccb74';
const NIGHT = '#34406b';

const TAPES = [
	{ colour: '#f5ead0', tilt: -6 },
	{ colour: '#d8705c', tilt: 5 },
	{ colour: '#f0c75e', tilt: 4 },
	{ colour: '#7da9b5', tilt: -5 }
];
const spot = (place: PlaceId, x: number, y: number, tilt: number, tape: number): Spot => ({
	place,
	x,
	y,
	tilt,
	tape: TAPES[tape]
});
const card = (
	x: number,
	y: number,
	width: number,
	height: number,
	tilt: number,
	colour: string
): Backing => ({ x, y, width, height, tilt, colour });

export const PAGES: Page[] = [
	{
		title: 'Sydney',
		backing: [
			card(12, 56, 196, 250, -2.2, SAGE),
			card(196, 222, 184, 240, 1.8, CLAY),
			card(18, 420, 200, 206, 1.4, WATTLE)
		],
		spots: [
			spot('harbour', 24, 14, -3, 0),
			spot('garden', 212, 22, 2.5, 1),
			spot('bondi', 30, 226, 2, 2),
			spot('centennial', 216, 236, -1.5, 3),
			spot('sydneypark', 22, 440, -2, 0),
			spot('luna', 210, 446, 3, 1)
		]
	},
	{
		title: 'Around Australia',
		backing: [card(182, 24, 192, 250, 2, CLAY), card(60, 318, 250, 270, -1.6, SAGE)],
		spots: [
			spot('stkilda', 26, 44, -2, 0),
			spot('mountains', 208, 60, 2.5, 3),
			spot('outback', 121, 360, -1.5, 2)
		]
	},
	{
		title: 'Overseas',
		backing: [card(14, 34, 200, 250, -1.8, WATTLE), card(180, 312, 196, 270, 1.6, NIGHT)],
		spots: [
			spot('paris', 30, 32, -2.5, 1),
			spot('tokyo', 212, 46, 2, 0),
			spot('newyork', 26, 334, 1.5, 2),
			spot('eve', 208, 352, -2, 0)
		]
	}
];

export const pageOf = (place: PlaceId) =>
	Math.max(
		0,
		PAGES.findIndex((page) => page.spots.some((spot) => spot.place === place))
	);

/** "5 of 6 found". New Year's Eve is a bonus, never one you're missing. */
export function found(page: Page, stamps: Day['stamps']): string {
	const ordinary = page.spots.filter(({ place }) => !PLACES[place].once);
	const got = ordinary.filter(({ place }) => place in stamps).length;
	const extra = page.spots.find(({ place }) => PLACES[place].once && place in stamps);
	return `${got} of ${ordinary.length} found${extra ? `, and ${PLACES[extra.place].name}` : ''}`;
}

const MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
/** A date (YYYY-MM-DD) as a postmark's two lines. */
export function postmark(date: string): [string, string] {
	const [year, month, day] = date.split('-');
	return [`${Number(day)} ${MONTHS[Number(month) - 1]}`, year];
}
