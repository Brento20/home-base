/**
 * What a goal needs: a private list with rough prices, which can become its savings pot. The AI
 * can fill it in (gear.server.ts), but the prices are guesses until the person says otherwise, and
 * the adding up is always done here.
 */
import { formatMoneyShort, parseMoney } from '#lib/features/expenses/money.js';
import { POT_MAX_CENTS, type Goal, type Need } from './goal.js';
import { kindOf } from './hints.js';

export const GEAR_MAX = 20;
export const NEED_MAX = 60;

/** Goals that could take some buying. Reading, resting and drinking less don't need a shop. */
export const needsGear = (title: string) =>
	!['drinking', 'mind', 'read', 'save'].includes(kindOf(title) ?? '');

/** What's still to get, in whole dollars (rounded up, because guesses run low). */
export function costOf(gear: Need[]): number {
	const cents = gear.reduce((sum, need) => sum + (need.got ? 0 : (need.cents ?? 0)), 0);
	return Math.ceil(cents / 100) * 100;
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

/** Theirs first, untouched, then whatever was suggested that isn't there already. */
export function addSuggested(mine: Need[], suggested: Need[]): Need[] {
	const key = (need: Need) => need.name.trim().toLowerCase();
	const kept = mine.filter((need) => need.name.trim());
	const have = new Set(kept.map(key));
	return [...kept, ...suggested.filter((need) => !have.has(key(need)))].slice(0, GEAR_MAX);
}

/** Whether the pot could be set to what's left to get, and isn't already. */
export const canSetPot = (goal: Pick<Goal, 'potCents'>, cost: number) =>
	cost >= 100 && cost <= POT_MAX_CENTS && cost !== goal.potCents;
