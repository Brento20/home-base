/**
 * What a goal needs: a private list with rough prices, which can become its savings pot. The AI
 * can fill it in (gear.server.ts), but the prices are guesses until the person says otherwise, and
 * the adding up is always done here.
 */
import { formatMoneyShort, parseMoney } from '#lib/features/expenses/money.js';
import { POT_MAX_CENTS, type Goal, type Need } from './goal.js';
import { isBeing, kindOf, type Kind } from './hints.js';

export const GEAR_MAX = 20;
export const NEED_MAX = 60;

/** Goals that could take some buying. Quitting, resting and seeing people don't need a shop. */
const BUYS: (Kind | null)[] = [
	null,
	'craft',
	'learn',
	'work',
	'move',
	'cook',
	'trip',
	'study',
	'reno',
	'garden',
	'pet',
	'share'
];
export const needsGear = (title: string) => !isBeing(title) && BUYS.includes(kindOf(title));

/** What's still to get, in whole dollars (rounded up, because guesses run low). */
export function costOf(gear: Need[]): number {
	const cents = gear.reduce((sum, need) => sum + (need.got ? 0 : (need.cents ?? 0)), 0);
	return Math.ceil(cents / 100) * 100;
}

/** What to say once the AI has filled it in: where prices came from, and which are its own estimate. */
export function pricesFrom({
	gear,
	sources,
	guessed
}: {
	gear: Need[];
	sources: string[];
	guessed: string[];
}): string {
	const list = (names: string[]) => new Intl.ListFormat('en-AU').format(names);
	if (guessed.length >= gear.length || !sources.length) return 'Added. The prices are estimates.';
	const from = `Added, with prices from ${list(sources)}.`;
	if (!guessed.length) return from;
	return guessed.length <= 3
		? `${from} Estimated: ${list(guessed)}.`
		: `${from} It couldn’t find ${guessed.length} of them, so those are estimates.`;
}

export function gearLine(gear: Need[]): string {
	if (!gear.length) return 'A list with rough prices';
	if (gear.every((need) => need.got)) return 'You’ve got the lot';
	const cost = costOf(gear);
	return cost ? `About ${formatMoneyShort(cost)} still to get` : 'Still a few things to get';
}

/** The list from its form (need-0-name, need-0-price, need-0-got…). A price it can't read is blank. */
export function parseGear(form: FormData): Need[] {
	const text = (name: string) => String(form.get(name) ?? '').trim();
	const found: Need[] = [];
	for (let at = 0; at < GEAR_MAX; at++) {
		const name = text(`need-${at}-name`).slice(0, NEED_MAX);
		if (!name) continue;
		const cents = parseMoney(text(`need-${at}-price`));
		found.push({
			name,
			cents: cents && cents <= POT_MAX_CENTS ? cents : null,
			got: form.has(`need-${at}-got`)
		});
	}
	return found;
}

/**
 * Theirs first, then whatever was suggested that isn't there already. One of theirs with no price
 * takes the suggested one; a price they have is never touched.
 */
export function addSuggested(mine: Need[], suggested: Need[]): Need[] {
	const key = (need: Need) => need.name.trim().toLowerCase();
	const kept = mine.filter((need) => need.name.trim());
	const have = new Set(kept.map(key));
	const prices = new Map(suggested.map((need) => [key(need), need.cents]));
	const priced = kept.map((need) => ({
		...need,
		cents: need.cents ?? prices.get(key(need)) ?? null
	}));
	return [...priced, ...suggested.filter((need) => !have.has(key(need)))].slice(0, GEAR_MAX);
}

/** Whether the pot could be set to what's left to get, and isn't already. */
export const canSetPot = (goal: Pick<Goal, 'potCents'>, cost: number) =>
	cost >= 100 && cost <= POT_MAX_CENTS && cost !== goal.potCents;
