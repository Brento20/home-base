/**
 * A day of Bin Chicken as the phone shows it: where the picnic is, your goes, and how everyone at
 * home is going. Built on the server (binchicken.server.ts); the words for it are here.
 */
import type { Tally } from './picnic.js';
import { GOES, isEve } from './picnic.js';
import type { PlaceId } from './places.js';

export interface Go extends Tally {
	id: string;
	number: number;
	/** False while it's being had, or if the phone died in the middle: it's spent either way. */
	finished: boolean;
}

export interface Standing {
	/** Whose: a profile id. */
	id: string;
	best: number;
	goes: number;
}

export interface Day {
	date: string;
	place: PlaceId;
	/** Who picked it (a profile id), or null when it's just the next place's turn. */
	pickedBy: string | null;
	/** Tomorrow's place, once whoever's in front has picked. */
	tomorrow: { place: PlaceId; by: string | null } | null;
	/** Whether you're in a home: picking's only for homes. */
	home: boolean;
	goes: Go[];
	/** Everyone at home who's had a go, the one in front first. */
	standings: Standing[];
	/** Your best score at each place you've been. */
	stamps: Partial<Record<PlaceId, number>>;
}

export const bestOf = (goes: Tally[]) => Math.max(0, ...goes.map((go) => go.dollars));

/** Whoever's in front, if anyone's got anything in the bin. */
export const leaderOf = (day: Day) => day.standings.find((one) => one.best > 0)?.id ?? null;

/** The day with one of your goes over, before home base has said the same. */
export function withFinished(day: Day, me: string, id: string, tally: Tally): Day {
	const goes = day.goes.map((go) => (go.id === id ? { ...go, ...tally, finished: true } : go));
	const best = bestOf(goes);
	const others = day.standings.filter((one) => one.id !== me);
	// Level isn't in front: whoever got there first is.
	const at = others.findIndex((one) => one.best < best);
	const mine = { id: me, best, goes: goes.length };
	return { ...day, goes, standings: others.toSpliced(at < 0 ? others.length : at, 0, mine) };
}

export const dayAfter = (date: string) =>
	new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10);
export const eveTomorrow = (day: Day) => isEve(dayAfter(day.date));

/** You've had your three, you're in front, and tomorrow's yours to choose. */
export const yourPick = (day: Day, me: string) =>
	day.home && day.goes.length >= GOES && leaderOf(day) === me && !eveTomorrow(day);

/** How you stand, in a line, for the start card. `nameOf` gives anyone else's name. */
export function standingLine(day: Day, me: string, nameOf: (id: string) => string): string | null {
	const leader = leaderOf(day);
	const mine = bestOf(day.goes);
	const played = day.goes.length > 0;
	const alone = !day.standings.some((one) => one.id !== me);
	if (leader && leader !== me) {
		const theirs = day.standings[0].best;
		if (!played) return `${nameOf(leader)} got away with $${theirs}. Beat that.`;
		if (mine === theirs)
			return `You’re level with ${nameOf(leader)} on $${mine}, who got there first.`;
		return `You’re on $${mine}. ${nameOf(leader)}’s in front on $${theirs}.`;
	}
	if (!played) return null;
	if (!mine) return 'Nothing in the bin yet today.';
	return alone ? `Your best today is $${mine}.` : `You’re in front on $${mine}.`;
}
