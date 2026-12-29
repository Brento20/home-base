/**
 * What a goal can bring with it, besides its step: a savings pot, a tally of money kept by not
 * going out, and a line about support for the tender ones. The app does every sum here, never
 * the AI, and none of it is ever shown to anyone else at home.
 */
import { daysBetween } from '#lib/time.js';
import type { Goal } from './goal.js';

export interface Pot {
	target: number;
	saved: number;
	left: number;
	/** 0 to 1. */
	part: number;
	/** What a week gets them there by the end of the year, in whole dollars; null near the end. */
	weekly: number | null;
}

export function potOf(
	goal: Pick<Goal, 'potCents' | 'savings' | 'year' | 'startsOn'> & { letGo?: boolean },
	today: string
): Pot | null {
	if (!goal.potCents) return null;
	const saved = goal.savings.reduce((sum, entry) => sum + entry.cents, 0);
	const left = Math.max(0, goal.potCents - saved);
	const from = today > goal.startsOn ? today : goal.startsOn;
	const days = daysBetween(from, `${goal.year}-12-31`) + 1;
	return {
		target: goal.potCents,
		saved,
		left,
		part: Math.min(1, Math.max(0, saved / goal.potCents)),
		// A pot whose goal was let go has no deadline.
		weekly: left && days >= 14 && !goal.letGo ? Math.ceil((left * 7) / days / 100) * 100 : null
	};
}

/** About what they've kept: a usual night's cost for every day done. Null when it's not on. */
export const keptOf = (goal: Pick<Goal, 'keptCents' | 'days'>): number | null =>
	goal.keptCents ? goal.keptCents * goal.days.length : null;

export type Theme = 'drinking' | 'mind';

/**
 * Goals that come with a line about support, worked out from their words each time rather than
 * kept anywhere as a label on a person.
 */
export function themeOf({ title, step }: Pick<Goal, 'title' | 'step'>): Theme | null {
	const words = `${title} ${step}`.toLowerCase();
	if (
		/\b(dry (month|january|july)|febfast|alcohol|alcoholic|booze|boozing|sober|sobriety|grog)\b/.test(
			words
		)
	)
		return 'drinking';
	if (
		/\bdrink(s|ing)?\b/.test(words) &&
		!/\b(water|tea|coffee|smoothies?|juice|milk|soft drinks?|energy drinks?)\b/.test(words)
	)
		return 'drinking';
	if (
		/mental health|anxi|depress|burn ?out|burnt out|panic|stress|\bmy (head|mind)\b|wellbeing/.test(
			words
		)
	)
		return 'mind';
	return null;
}

/** Amounts of money someone typed, in cents: "$5,000", "5000", "5k". */
export const amountsIn = (text: string): number[] =>
	[...text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k\b|grand\b)?/gi)].map(([, number, thousands]) =>
		Math.round(Number(number.replaceAll(',', '')) * (thousands ? 1000 : 1) * 100)
	);
