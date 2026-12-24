/**
 * What this phone keeps about Bin Chicken: today's goes, a stamp for everywhere you've been, and
 * whether the sound's on. Only counted goes come here; ones just for fun leave nothing behind.
 */
import { FOOD, type FoodId } from './food.js';
import { GOES, type Picnic } from './picnic.js';
import { isPlace, type PlaceId } from './places.js';

/** How one go turned out. */
export interface Tally {
	dollars: number;
	/** The best trip to the bin: what was in it, and what it came to. */
	best: { dollars: number; kinds: FoodId[] } | null;
	/** Things still on his back when time ran out. */
	left: number;
}

export interface Kept {
	date: string;
	goes: Tally[];
	/** The best score at each place. A stamp's worth that much. */
	stamps: Partial<Record<PlaceId, number>>;
	sound: boolean;
}

/** By person: two people can share a phone, but not each other's goes. */
const key = (person: string) => `hb-bin-chicken:${person}`;
const NOTHING: Kept = { date: '', goes: [], stamps: {}, sound: true };

const whole = (value: unknown): value is number =>
	typeof value === 'number' && Number.isInteger(value) && value >= 0;

function readTally(value: unknown): Tally | null {
	const { dollars, best, left } = (value ?? {}) as Partial<Tally>;
	if (!whole(dollars) || !whole(left)) return null;
	const fine =
		best &&
		whole(best.dollars) &&
		Array.isArray(best.kinds) &&
		best.kinds.every((kind) => Object.hasOwn(FOOD, kind));
	return { dollars, left, best: fine ? { dollars: best.dollars, kinds: best.kinds } : null };
}

/** Anything odd in what was kept is left out, never trusted. */
export function readKept(raw: string | null): Kept {
	try {
		const { date, goes, stamps, sound } = (JSON.parse(raw ?? '{}') ?? {}) as Partial<Kept>;
		return {
			date: typeof date === 'string' ? date : '',
			goes: (Array.isArray(goes) ? goes : [])
				.map(readTally)
				.filter((go) => go !== null)
				.slice(0, GOES),
			stamps: Object.fromEntries(
				Object.entries(stamps ?? {}).filter(([place, best]) => isPlace(place) && whole(best))
			),
			sound: sound !== false
		};
	} catch {
		return { ...NOTHING };
	}
}

/** The goes had at a day's picnic. Yesterday's don't count toward today's three. */
export const goesOn = (kept: Kept, date: string) => (kept.date === date ? kept.goes : []);
export const bestOf = (goes: Tally[]) => Math.max(0, ...goes.map((go) => go.dollars));

/** Adds a go, and the place's stamp. A fourth go changes nothing. */
export function withGo(kept: Kept, { date, place }: Picnic, go: Tally): Kept {
	const goes = goesOn(kept, date);
	if (goes.length >= GOES) return kept;
	return {
		...kept,
		date,
		goes: [...goes, go],
		stamps: { ...kept.stamps, [place]: Math.max(kept.stamps[place] ?? 0, go.dollars) }
	};
}

export function loadKept(person: string): Kept {
	try {
		return readKept(localStorage.getItem(key(person)));
	} catch {
		return { ...NOTHING };
	}
}
export function keep(person: string, kept: Kept) {
	try {
		localStorage.setItem(key(person), JSON.stringify(kept));
	} catch {
		// Private browsing or full: it lasts until the page closes.
	}
}
