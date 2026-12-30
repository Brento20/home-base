/**
 * What this phone keeps about Bin Chicken: whether the sound's on, and the go being had until
 * home base has its score, and a new stamp nobody's seen stuck in yet. Scores and stamps themselves are kept by home base.
 */
import { FOOD } from './food.js';
import type { Tally } from './picnic.js';
import { isPlace, type PlaceId } from './places.js';

/** A go home base hasn't heard the end of: the phone died, or lost its connection. */
export interface Unsent {
	id: string;
	tally: Tally;
	/** Whole seconds played. */
	seconds: number;
}

export interface Kept {
	sound: boolean;
	unsent: Unsent | null;
	/** The newest stamp, until the book's been opened and it's gone in. */
	toStick: PlaceId | null;
}

/** By person: two people can share a phone, but not each other's goes. */
const key = (person: string) => `hb-bin-chicken:${person}`;

const whole = (value: unknown): value is number =>
	typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** A tally from outside (storage, a request), or null if it isn't one. */
export function readTally(value: unknown): Tally | null {
	const { dollars, best, left } = (value ?? {}) as Partial<Tally>;
	if (!whole(dollars) || !whole(left)) return null;
	if (best === null || best === undefined) return { dollars, best: null, left };
	const { kinds } = best;
	if (!whole(best.dollars) || !Array.isArray(kinds)) return null;
	if (!kinds.every((kind) => typeof kind === 'string' && Object.hasOwn(FOOD, kind))) return null;
	return { dollars, best: { dollars: best.dollars, kinds }, left };
}

/** Anything odd in what was kept is left out, never trusted. */
export function readKept(raw: string | null): Kept {
	try {
		const { sound, unsent, toStick } = (JSON.parse(raw ?? '{}') ?? {}) as Partial<Kept>;
		const tally = readTally(unsent?.tally);
		return {
			sound: sound !== false,
			unsent:
				unsent && tally && typeof unsent.id === 'string' && whole(unsent.seconds)
					? { id: unsent.id, seconds: unsent.seconds, tally }
					: null,
			toStick: typeof toStick === 'string' && isPlace(toStick) ? toStick : null
		};
	} catch {
		return { sound: true, unsent: null, toStick: null };
	}
}

export function loadKept(person: string): Kept {
	try {
		return readKept(localStorage.getItem(key(person)));
	} catch {
		return { sound: true, unsent: null, toStick: null };
	}
}
export function keep(person: string, kept: Kept) {
	try {
		localStorage.setItem(key(person), JSON.stringify(kept));
	} catch {
		// Private browsing or full: it lasts until the page closes.
	}
}
