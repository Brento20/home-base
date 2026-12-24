/**
 * Bin Chicken on the server: three goes a day, the best one counts, and whoever's in front at
 * home picks where tomorrow's picnic is. The rules live in the database (migration
 * 20261231000400_bin_chicken.sql): how many goes, when they started, who's in front, whose pick
 * it is. This works out the place when nobody's picked, and turns away scores that can't be.
 *
 * Sample mode (no Supabase) keeps it in memory with the same rules: Chris has had two goes.
 */
import { error } from '@sveltejs/kit';
import { myId } from '#lib/features/household/household.server.js';
import { puzzleDay } from '#lib/features/letterbox/game.js';
import { friendlyMessage } from '#lib/server/db.js';
import { dayAfter, leaderOf, type Day, type Go } from './day.js';
import { GO_SECONDS, GOES, isEve, placeFor, possible, type Tally } from './picnic.js';
import { isPlace, PLACES, type PlaceId } from './places.js';

/** The day as the database tells it: a place only if somebody picked one. */
interface Status extends Omit<Day, 'place' | 'pickedBy' | 'tomorrow'> {
	picked: { place: string; by: string | null } | null;
	tomorrow: { place: string; by: string | null } | null;
}

/** Fills in the place. New Year's Eve is the harbour, whatever anyone picked. */
function dayFrom({ picked, tomorrow, ...rest }: Status): Day {
	const chosen = !isEve(rest.date) && picked && isPlace(picked.place) ? picked.place : null;
	return {
		...rest,
		place: chosen ?? placeFor(rest.date),
		pickedBy: chosen ? picked!.by : null,
		tomorrow: tomorrow && isPlace(tomorrow.place) ? { ...tomorrow, place: tomorrow.place } : null
	};
}

/**
 * The database says no. 409 is a phone that's behind (it's a new day, the picnic's elsewhere,
 * somebody's beaten you): it loads the day again. The others are answers for the person.
 */
async function call<T>(locals: App.Locals, name: string, args: Record<string, unknown> = {}) {
	const { data, error: problem } = await locals.supabase!.rpc(name, args);
	if (!problem) return data as T;
	if (problem.code === '42501') error(401, problem.message);
	if (problem.code === 'P0002') error(409, problem.message);
	if (problem.code === '22023') error(400, problem.message);
	error(500, friendlyMessage(problem));
}

export async function picnicDay(locals: App.Locals): Promise<Day> {
	if (!locals.supabase) return dayFrom(sample.status(myId(locals)));
	return dayFrom(await call<Status>(locals, 'bin_chicken_status'));
}

/** Uses up a go, as it begins. The phone says which picnic it's got out, and it has to be today's. */
export async function startGo(locals: App.Locals, date: string, place: PlaceId): Promise<Go> {
	if (!locals.supabase) return sample.start(myId(locals), date, place);
	return call<Go>(locals, 'bin_chicken_start', {
		for_date: date,
		at_place: place,
		in_turn: placeFor(date)
	});
}

/** What got to the bin. Answers with the day as it stands now. */
export async function finishGo(
	locals: App.Locals,
	go: string,
	tally: Tally,
	seconds: number
): Promise<Day> {
	if (!possible(tally, seconds)) error(400, 'Nobody’s that quick');
	if (!locals.supabase) return dayFrom(sample.finish(myId(locals), go, tally));
	return dayFrom(
		await call<Status>(locals, 'bin_chicken_finish', {
			go,
			played: Math.min(GO_SECONDS, seconds),
			in_the_bin: tally.dollars,
			best_trip: tally.best?.dollars ?? null,
			trip_kinds: tally.best?.kinds ?? null,
			still_on: tally.left
		})
	);
}

/** Where tomorrow is, if you're in front. Any of the twelve but today's. */
export async function pickPlace(locals: App.Locals, date: string, place: PlaceId): Promise<Day> {
	const today = await picnicDay(locals);
	if (PLACES[place].once || place === today.place) error(400, 'Pick somewhere else');
	if (!locals.supabase) return dayFrom(sample.pick(myId(locals), date, place));
	return dayFrom(
		await call<Status>(locals, 'bin_chicken_pick', { for_date: date, at_place: place })
	);
}

// Sample mode ------------------------------------------------------------------------------------

const sample = (() => {
	type Kept = Go & { player: string; date: string; place: PlaceId; at: number };
	const goes: Kept[] = [];
	const picks = new Map<string, { place: string; by: string | null }>();
	const CHRIS = { id: 'sample-chris', best: 118, goes: 2, at: 0 };

	function status(player: string): Status {
		const date = puzzleDay();
		const mine = goes.filter((go) => go.player === player);
		const today = mine.filter((go) => go.date === date);
		const best = Math.max(0, ...today.map((go) => go.dollars));
		const at = today.find((go) => go.dollars === best)?.at ?? 0;
		const stamps: Day['stamps'] = {};
		for (const go of mine)
			if (go.finished) stamps[go.place] = Math.max(stamps[go.place] ?? 0, go.dollars);
		return {
			date,
			home: true,
			picked: picks.get(date) ?? null,
			tomorrow: picks.get(dayAfter(date)) ?? null,
			goes: today.map(({ id, number, finished, dollars, best, left }) => ({
				id,
				number,
				finished,
				dollars,
				best,
				left
			})),
			standings: [CHRIS, ...(today.length ? [{ id: player, best, goes: today.length, at }] : [])]
				.sort((a, b) => b.best - a.best || a.at - b.at)
				.map(({ id, best, goes }) => ({ id, best, goes })),
			stamps
		};
	}

	return {
		status,
		start(player: string, date: string, place: PlaceId): Go {
			const today = dayFrom(status(player));
			if (today.date !== date || today.place !== place) error(409, 'There’s a new picnic');
			const number = goes.filter((go) => go.player === player && go.date === date).length + 1;
			if (number > GOES) error(409, 'That’s your three for today');
			const go = {
				id: crypto.randomUUID(),
				number,
				finished: false,
				dollars: 0,
				best: null,
				left: 0
			};
			goes.push({ ...go, player, date, place, at: Date.now() });
			return go;
		},
		finish(player: string, id: string, tally: Tally): Status {
			const go = goes.find((one) => one.id === id && one.player === player);
			if (!go) error(409, 'That go isn’t yours');
			if (!go.finished) Object.assign(go, tally, { finished: true, at: Date.now() });
			const now = status(player);
			if (now.tomorrow?.by !== leaderOf(dayFrom(now))) picks.delete(dayAfter(now.date));
			return status(player);
		},
		pick(player: string, date: string, place: PlaceId): Status {
			const now = status(player);
			if (date !== dayAfter(now.date) || isEve(date)) error(409, 'There’s a new picnic');
			if (leaderOf(dayFrom(now)) !== player)
				error(409, 'You’ve been beaten, so it’s not your pick any more');
			picks.set(date, { place, by: player });
			return status(player);
		}
	};
})();
