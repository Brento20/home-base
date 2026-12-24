/**
 * The day's picnic: where it is, what's been packed and what else goes wrong. All of it follows
 * from the date and the place, so everyone's is the same without anyone having to be told. A new
 * one at 2am Sydney time, with Letterbox's word (`puzzleDay`).
 */
import { FOOD, foodOf, tripWorth, type FoodId } from './food.js';
import { PLACE_IDS, PLACES, type Nuisance, type PlaceId } from './places.js';

/** Seconds in a go, and goes in a day. The best one counts. */
export const GO_SECONDS = 30;
export const GOES = 3;

const DAY = 86_400_000;
const FIRST = '2026-12-24';

export interface Picnic {
	date: string;
	/** Days since the first picnic, from 1. */
	number: number;
	place: PlaceId;
	nuisance: Nuisance | null;
	/** The big prize on Nanna's rug, and everything else on the rugs that day. */
	prize: FoodId;
	food: FoodId[];
}

/** A small random number maker that always gives the same run for the same start. */
export const seeded = (n: number) => () => {
	n = (n + 0x6d2b79f5) | 0;
	let t = Math.imul(n ^ (n >>> 15), 1 | n);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function shuffled<T>(list: readonly T[], random: () => number): T[] {
	const all = [...list];
	for (let i = all.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[all[i], all[j]] = [all[j], all[i]];
	}
	return all;
}

export const picnicNumber = (date: string) =>
	Math.round((Date.parse(date) - Date.parse(FIRST)) / DAY) + 1;

/** On New Year's Eve everyone's at the harbour for the fireworks, whoever won. */
export const isEve = (date: string) => date.endsWith('-12-31');

/** Where it is when nobody's picked: all twelve in a shuffled order, then shuffled again. */
export function placeFor(date: string): PlaceId {
	if (isEve(date)) return 'eve';
	const n = Math.max(0, picnicNumber(date) - 1);
	const round = Math.floor(n / PLACE_IDS.length);
	const order = shuffled(PLACE_IDS, seeded(round * 71 + 9));
	return order[n % PLACE_IDS.length];
}

/**
 * Chips, prawns and the two things that aren't food always come. The rest take turns, half one
 * day and half the next, so everything turns up within two days.
 */
const TAKES_TURNS: FoodId[] = [
	'fairy',
	'roll',
	'snag',
	'lam',
	'melon',
	'pie',
	'bun',
	'sushi',
	'banh',
	'mango',
	'pine',
	'icy',
	'avo'
];

function packedFor(number: number, place: PlaceId): Pick<Picnic, 'prize' | 'food'> {
	const odd = number % 2 !== 0;
	const order = shuffled(TAKES_TURNS, seeded(Math.ceil(number / 2) * 31 + 2));
	return {
		prize: PLACES[place].prize ?? (odd ? 'pav' : 'chook'),
		food: [...(PLACES[place].food ?? []), ...(odd ? order.slice(0, 7) : order.slice(7))]
	};
}

/** On top of a place's own trouble, two days in five bring one more. */
function nuisanceFor(number: number, place: PlaceId): Nuisance | null {
	const { extras = ['sprinkler', 'toddler', 'magpie'], quiet } = PLACES[place];
	const random = seeded(number * 613 + 5);
	const one = extras[Math.floor(random() * extras.length)];
	return quiet || random() < 0.4 ? one : null;
}

/** `place` is where the winner picked; without it, the next in the rotation. */
export function picnicFor(date: string, place: PlaceId = placeFor(date)): Picnic {
	const number = picnicNumber(date);
	return {
		date,
		number,
		place,
		nuisance: nuisanceFor(number, place),
		...packedFor(number, place)
	};
}

/** Everything worth taking that day, dearest first, for the start screen. */
export const onTheRugs = (picnic: Picnic): FoodId[] =>
	[picnic.prize, 'chips' as const, 'prawn' as const, ...picnic.food]
		.filter((id) => FOOD[id].dollars > 0)
		.sort((a, b) => FOOD[b].dollars - FOOD[a].dollars);

/** How one go turned out. */
export interface Tally {
	dollars: number;
	/** The best trip to the bin: what was in it, and what it came to. */
	best: { dollars: number; kinds: FoodId[] } | null;
	/** Things still on his back when time ran out. */
	left: number;
}

/**
 * More than anyone could carry off in that long: three times what the game's own player manages
 * in a whole go, so a real score is never turned away. The database draws the same line
 * (bin_chicken_finish).
 */
export const mostIn = (seconds: number) => 150 + 25 * seconds;

/**
 * Could a go have gone like that? The score comes from the phone, so what can be checked is:
 * the best trip is made of food, worth what it says, and there was time to make enough of them.
 */
export function possible({ dollars, best, left }: Tally, seconds: number): boolean {
	const whole = [dollars, left, best?.dollars ?? 0].every((n) => Number.isInteger(n) && n >= 0);
	if (!whole || left > 60 || dollars > mostIn(seconds)) return false;
	if (!best || !dollars) return !best && !dollars;
	const { kinds } = best;
	if (!kinds.length || kinds.length > 60 || !kinds.every((kind) => Object.hasOwn(FOOD, kind)))
		return false;
	const most = tripWorth(
		kinds.reduce((sum, kind) => sum + foodOf(kind).dollars, 0),
		kinds.length
	);
	// A trip there and back takes a second at the very least.
	return best.dollars <= most && best.dollars <= dollars && dollars <= best.dollars * (seconds + 1);
}
