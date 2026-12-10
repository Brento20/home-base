import { json } from '@sveltejs/kit';
import { homeForecast } from '#lib/features/weather/weather.server.js';
import type { RequestHandler } from './$types';

/**
 * Today's weather where home is, for the temperature beside the date (TodayWeather.svelte).
 * Asked for by the phone after Today is on screen, so a slow forecast never holds up the page.
 * `{ weather: null }` when there's nothing to show; the date just stands alone then.
 */
export const GET: RequestHandler = async ({ locals }) => {
	// The Worker's own fetch, not SvelteKit's: only it passes on Cloudflare's cache settings.
	const weather = await homeForecast(locals, fetch);
	// The phone keeps its own copy (with when it got it); the browser shouldn't keep another.
	return json({ weather }, { headers: { 'cache-control': 'private, no-store' } });
};
