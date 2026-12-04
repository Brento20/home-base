/**
 * The pool light's shared switches, like the snow's (snow.svelte.ts): its season, and a short
 * preview (turning it on outside the season shows a few seconds of it, so you can see what
 * you've chosen).
 */
import { todayISO } from '#lib/time.js';

let previewing = $state(false);
let timer: ReturnType<typeof setTimeout> | undefined;

/**
 * Summer, every year, in the home's time zone: from Boxing Day (the day after the snow ends)
 * to the end of February, both included. It runs over New Year, so it's the end of one year or
 * the start of the next. Month-day strings compare in order, and "02-29" covers leap years
 * (in other years the last day is the 28th, which is also before it).
 */
export const POOL_FROM = '12-26';
export const POOL_UNTIL = '02-29';

export function isPoolSeason(today = todayISO()) {
	const day = today.slice(5, 10);
	return day >= POOL_FROM || day <= POOL_UNTIL;
}

export const isPoolPreviewing = () => previewing;

export function previewPool(ms = 9000) {
	previewing = true;
	clearTimeout(timer);
	timer = setTimeout(() => (previewing = false), ms);
}

export function endPoolPreview() {
	clearTimeout(timer);
	previewing = false;
}
