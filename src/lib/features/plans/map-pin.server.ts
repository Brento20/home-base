import { MAP_SEARCH_URL } from '$app/env/private';
import { pointFrom, type MapPoint, type Place } from './place.js';

/**
 * Where a found place is on the map, for its pin in Apple Calendar: OpenStreetMap's public search
 * (Nominatim), once for each place looked up, then kept with the place.
 *
 * Its rules (https://operations.osmfoundation.org/policies/nominatim/) shape this: one search at a
 * time and only when someone looks a place up (never while they type, never in a scheduled job),
 * the answer kept, the app named, OpenStreetMap credited where the place is shown, and a way to
 * turn it off without a new version (MAP_SEARCH_URL set to "off"). Only venues are sent, since the
 * place lookup never answers with someone's home.
 */

const SEARCH_URL = 'https://nominatim.openstreetmap.org/search';

/** The place's spot on the map; null when it isn't found or the search is off or down. */
export async function findOnMap(
	place: Pick<Place, 'name' | 'address'>,
	country: string | undefined,
	fetchFn: typeof fetch = fetch,
	searchUrl: string = MAP_SEARCH_URL || SEARCH_URL
): Promise<MapPoint | null> {
	// No street number, no building to find: a pin in the wrong spot is worse than none.
	if (searchUrl === 'off' || !/\d/.test(place.address)) return null;
	const url = new URL(searchUrl);
	url.searchParams.set('q', place.address);
	url.searchParams.set('format', 'jsonv2');
	url.searchParams.set('limit', '1');
	if (country) url.searchParams.set('countrycodes', country.toLowerCase());
	try {
		const response = await fetchFn(url, {
			headers: { 'user-agent': 'household-planner/1.0', accept: 'application/json' },
			signal: AbortSignal.timeout(4000)
		});
		if (!response.ok) {
			console.error('[map pin]', response.status);
			return null;
		}
		const [found] = (await response.json()) as {
			lat?: string;
			lon?: string;
			place_rank?: number;
		}[];
		// Rank 30 is a building; lower is only its street or suburb, which could be a kilometre off.
		if (found?.place_rank !== 30) return null;
		return pointFrom({ latitude: Number(found.lat), longitude: Number(found.lon) });
	} catch (problem) {
		console.error('[map pin]', problem instanceof Error ? problem.message : problem);
		return null;
	}
}
