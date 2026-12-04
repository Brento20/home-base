/**
 * Display preferences: a few independent ways for each person to make home base calmer to look
 * at, without changing it for anyone else in the home. Kept on the person's profile
 * (`profiles.display_prefs`), read with the profile on every request (hooks.server.ts), so the
 * first paint is already right. Anything missing or unknown falls back to the default, which is
 * home base as designed.
 */

import { NUDGE_AMOUNTS, type NudgeAmount } from '#lib/features/expenses/nudge.js';

export const CARD_LIMITS = [1, 3, 5] as const;

/**
 * Skinny dip (the pool light, `poolLight`): built, but not out yet. Preferences shows its switch,
 * turned off with "Coming soon", and the water never shows, whatever anyone saved. Set this to
 * true to launch it, and bring back its end-to-end journey (e2e/journeys.spec.ts).
 */
export const SKINNY_DIP_READY = false;

/** Whether Skinny dip shows for these preferences. */
export const skinnyDipOn = (prefs: { poolLight: boolean }) => SKINNY_DIP_READY && prefs.poolLight;

/** The pool light's light: always day, always night, or following the time of day. */
export const POOL_TIMES = ['dynamic', 'day', 'night'] as const;
export type PoolTime = (typeof POOL_TIMES)[number];

/** The pool light's sliders: their range, step and starting point (the look as designed). */
export const POOL_SLIDERS = {
	poolSpeed: { min: 0.25, max: 2, step: 0.05, initial: 1 },
	poolFocus: { min: 0.5, max: 3, step: 0.1, initial: 1.9 },
	poolAberration: { min: 0, max: 3, step: 0.1, initial: 1.7 }
} as const;
export type PoolSlider = keyof typeof POOL_SLIDERS;
export type CardLimit = (typeof CARD_LIMITS)[number] | 'all';

export interface DisplayPrefs {
	/** Tone down the decorative glows (the backdrop's, the next plan's). */
	reduceGlow: boolean;
	/** Placeholders and headings stay put instead of changing. */
	staticPlaceholders: boolean;
	/** No summary line under the date on Today. */
	hideDailySummary: boolean;
	/** How many of Today's coming-up cards show before "Show N more". */
	todayCardLimit: CardLimit;
	/** Today's coming-up as the big swipeable cards, or a compact list. */
	todayCardLayout: 'cards' | 'list';
	/** A gentle note on Today once you owe more than this many dollars; 0 is off. */
	settleNudge: NudgeAmount;
	/** The snow globe behind the page, late November to Christmas: tilt to move the snow, shake to swirl it. */
	snowGlobe: boolean;
	/** The pool light behind the page: tap for ripples, tilt to move the light. */
	poolLight: boolean;
	/** Day, night, or following the time of day (with golden hours, 7 to 9 and 5 to 7). */
	poolTime: PoolTime;
	/** How fast the water moves, times as designed. */
	poolSpeed: number;
	/** How tightly the water focuses the light into lines. */
	poolFocus: number;
	/** How far red and blue part at the edges of the lines of light. */
	poolAberration: number;
}

export const DEFAULT_DISPLAY: DisplayPrefs = {
	reduceGlow: false,
	staticPlaceholders: false,
	hideDailySummary: false,
	todayCardLimit: 'all',
	todayCardLayout: 'cards',
	settleNudge: 0,
	snowGlobe: false,
	poolLight: false,
	poolTime: 'dynamic',
	poolSpeed: POOL_SLIDERS.poolSpeed.initial,
	poolFocus: POOL_SLIDERS.poolFocus.initial,
	poolAberration: POOL_SLIDERS.poolAberration.initial
};

/** A slider's value kept to its range and step; anything else is its starting point. */
export function poolSlider(key: PoolSlider, value: unknown): number {
	const { min, max, step, initial } = POOL_SLIDERS[key];
	if (typeof value !== 'number' || !Number.isFinite(value)) return initial;
	const stepped = Math.round(Math.min(max, Math.max(min, value)) / step) * step;
	return Math.round(stepped * 100) / 100;
}

/** Reads stored preferences, keeping only what's recognised; the rest is the default. */
export function parseDisplay(value: unknown): DisplayPrefs {
	const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
	const flag = (key: keyof DisplayPrefs) =>
		typeof raw[key] === 'boolean' ? (raw[key] as boolean) : (DEFAULT_DISPLAY[key] as boolean);
	const limit = raw.todayCardLimit;
	return {
		reduceGlow: flag('reduceGlow'),
		staticPlaceholders: flag('staticPlaceholders'),
		hideDailySummary: flag('hideDailySummary'),
		todayCardLimit:
			limit === 'all' || (CARD_LIMITS as readonly unknown[]).includes(limit)
				? (limit as CardLimit)
				: DEFAULT_DISPLAY.todayCardLimit,
		todayCardLayout: raw.todayCardLayout === 'list' ? 'list' : 'cards',
		settleNudge: (NUDGE_AMOUNTS as readonly unknown[]).includes(raw.settleNudge)
			? (raw.settleNudge as NudgeAmount)
			: 0,
		snowGlobe: flag('snowGlobe'),
		poolLight: flag('poolLight'),
		poolTime: (POOL_TIMES as readonly unknown[]).includes(raw.poolTime)
			? (raw.poolTime as PoolTime)
			: DEFAULT_DISPLAY.poolTime,
		poolSpeed: poolSlider('poolSpeed', raw.poolSpeed),
		poolFocus: poolSlider('poolFocus', raw.poolFocus),
		poolAberration: poolSlider('poolAberration', raw.poolAberration)
	};
}

/** The cookie that holds them in sample mode (no database to keep them in). */
export const DISPLAY_COOKIE = 'hb-display';
