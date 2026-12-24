/**
 * How Bin Chicken challenges went, for the postcards themselves (postcards.server.ts reads this;
 * binchicken.server.ts, which sends postcards, reads those: apart, so neither goes in a circle).
 */
import { myId } from '#lib/features/household/household.server.js';
import { dbError } from '#lib/server/db.js';
import { bestOf, type Go } from './day.js';
import { readTally } from './phone.js';
import { isPlace, type PlaceId } from './places.js';
import type { PostcardPicnic } from '#lib/types.js';

/** A challenge postcard's picnic, checked over (the database wrote it, but it's still JSON). */
export function picnicOn(value: unknown): PostcardPicnic | null {
	const { date, place, dollars, best } = (value ?? {}) as Partial<Record<string, unknown>>;
	const tally = readTally({ dollars, best, left: 0 });
	if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date)) return null;
	if (typeof place !== 'string' || !isPlace(place) || !tally) return null;
	return { date, place, dollars: tally.dollars, best: tally.best, answer: null };
}

/** The answers to some challenge postcards: your own, or on one you sent, your friend's. */
export async function answersTo(locals: App.Locals, cards: string[]) {
	const answers = new Map<string, { best: number; goes: number }>();
	if (!cards.length) return answers;
	if (!locals.supabase) {
		const me = myId(locals);
		for (const card of cards) {
			const goes = sampleGoes.filter((go) => go.challenge === card && go.player === me);
			if (goes.length) answers.set(card, { best: bestOf(goes), goes: goes.length });
		}
		return answers;
	}
	const { data, error } = await locals.supabase.rpc('bin_chicken_answers', { cards });
	if (error) dbError(error);
	for (const { card, best, goes } of (data ?? []) as { card: string; best: number; goes: number }[])
		answers.set(card, { best, goes });
	return answers;
}

/** Every go anyone's had in sample mode. */
export const sampleGoes: (Go & {
	player: string;
	date: string;
	place: PlaceId;
	/** The postcard it answers, or null for one of the day's own. */
	challenge: string | null;
	at: number;
})[] = [];
