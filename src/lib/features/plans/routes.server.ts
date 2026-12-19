import { GOOGLE_ROUTES_KEY, GOOGLE_ROUTES_URL } from '$app/env/private';
import { readHomeWeather } from '#lib/features/weather/weather.server.js';
import type { Place } from './place.js';

/**
 * Leave by, on a plan's day: how long the drive is from home (Google's Routes API, with traffic
 * for the time you'd leave), so the plan can say "Leave by 6:35 pm". Home is the suburb picked
 * for the weather (Home settings), to about a kilometre; the place goes as its address. Nothing
 * else is sent. Needs GOOGLE_ROUTES_KEY; without it, plans offer Directions alone.
 */

export const routesConfigured = Boolean(GOOGLE_ROUTES_KEY);

/** How long before a plan the leave-by time shows: from this morning, roughly. */
export const LEAVE_BY_WITHIN_MS = 12 * 3_600_000;

/** Drive minutes from home to the place, leaving at `leaving`; null if unknown. */
export async function driveMinutes(
	locals: App.Locals,
	fetchFn: typeof fetch,
	place: Pick<Place, 'name' | 'address'>,
	leaving: Date
): Promise<{ minutes: number; from: string } | null> {
	if (!locals.supabase) return { minutes: 22, from: 'home' };
	if (!GOOGLE_ROUTES_KEY) return null;
	const { picked } = await readHomeWeather(locals);
	if (!picked || !place.address) return null;
	const url =
		(GOOGLE_ROUTES_URL || 'https://routes.googleapis.com').replace(/\/$/, '') +
		'/directions/v2:computeRoutes';
	try {
		const response = await fetchFn(url, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				'x-goog-api-key': GOOGLE_ROUTES_KEY,
				'x-goog-fieldmask': 'routes.duration'
			},
			body: JSON.stringify({
				origin: {
					location: { latLng: { latitude: picked.latitude, longitude: picked.longitude } }
				},
				destination: { address: [place.name, place.address].filter(Boolean).join(', ') },
				travelMode: 'DRIVE',
				routingPreference: 'TRAFFIC_AWARE',
				// The API wants a time ahead; a little in the future stands in for "now".
				departureTime: new Date(Math.max(leaving.getTime(), Date.now() + 60_000)).toISOString()
			}),
			signal: AbortSignal.timeout(6000)
		});
		if (!response.ok) {
			console.error('[routes]', response.status, (await response.text()).slice(0, 200));
			return null;
		}
		const body = (await response.json()) as { routes?: { duration?: string }[] };
		const seconds = Number.parseInt(body.routes?.[0]?.duration ?? '', 10);
		if (!Number.isFinite(seconds) || seconds <= 0) return null;
		return { minutes: Math.ceil(seconds / 60), from: picked.name };
	} catch (problem) {
		console.error('[routes]', problem instanceof Error ? problem.message : problem);
		return null;
	}
}
