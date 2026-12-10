import { friendlyMessage } from '#lib/server/db.js';
import {
	cityInZone,
	readForecast,
	readMatches,
	roughly,
	type PlaceMatch,
	type Weather,
	type WeatherPlace
} from './weather.js';

/**
 * Asking Open-Meteo, from the server: the phone only ever talks to home base, so Open-Meteo sees
 * a rounded place and a Cloudflare address, never who's asking. Answers are kept a while, on
 * this Worker and in Cloudflare's cache, so a home opening Today all day asks a handful of times
 * an hour at most (the free API allows 10,000 a day).
 */

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const SEARCH_URL = 'https://geocoding-api.open-meteo.com/v1/search';

/** A forecast is good for ten minutes; a place's coordinates for a day. */
const FORECAST_KEEP_S = 600;
const PLACE_KEEP_S = 86_400;
/** Open-Meteo answers in a few hundred milliseconds; past this, Today just goes without. */
const WAIT_MS = 3000;

type Fetch = typeof fetch;

/** This Worker's copies, by request address, while they're good. Small: one per home's place. */
const kept = new Map<string, { until: number; body: unknown }>();
const KEEP_AT_MOST = 200;

async function ask(fetchFn: Fetch, url: string, keepFor: number): Promise<unknown> {
	const copy = kept.get(url);
	if (copy && copy.until > Date.now()) return copy.body;
	const response = await fetchFn(url, {
		headers: { accept: 'application/json' },
		signal: AbortSignal.timeout(WAIT_MS),
		// Cloudflare keeps the answer for every Worker in the region (ignored outside Workers).
		cf: { cacheTtl: keepFor, cacheEverything: true }
	} as RequestInit);
	if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`);
	const body: unknown = await response.json();
	if (kept.size >= KEEP_AT_MOST) kept.delete(kept.keys().next().value!);
	kept.set(url, { until: Date.now() + keepFor * 1000, body });
	return body;
}

/** For tests: forget every kept answer. */
export const forgetKept = () => kept.clear();

export async function forecastFor(
	fetchFn: Fetch,
	place: WeatherPlace,
	timeZone: string
): Promise<Weather | null> {
	const url = new URL(FORECAST_URL);
	url.searchParams.set('latitude', String(roughly(place.latitude)));
	url.searchParams.set('longitude', String(roughly(place.longitude)));
	url.searchParams.set('current', 'temperature_2m');
	url.searchParams.set('hourly', 'weather_code,precipitation_probability');
	url.searchParams.set(
		'daily',
		'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_gusts_10m_max'
	);
	url.searchParams.set('timezone', timeZone);
	url.searchParams.set('forecast_days', '1');
	return readForecast(place.name, await ask(fetchFn, url.href, FORECAST_KEEP_S));
}

/** Suburbs and towns by name, best first, those in the home's own time zone ahead of the rest. */
export async function searchPlaces(
	fetchFn: Fetch,
	name: string,
	homeZone: string
): Promise<PlaceMatch[]> {
	const url = new URL(SEARCH_URL);
	url.searchParams.set('name', name);
	url.searchParams.set('count', '10');
	url.searchParams.set('language', 'en');
	return readMatches(await ask(fetchFn, url.href, PLACE_KEEP_S), homeZone);
}

/** The city in the home's time zone, found once a day: the weather before anyone picks a suburb. */
export async function placeFromZone(fetchFn: Fetch, timeZone: string) {
	const city = cityInZone(timeZone);
	if (!city) return null;
	const [match] = await searchPlaces(fetchFn, city, timeZone);
	return match ?? null;
}

// ---- Sample mode: no Open-Meteo, so the journeys see the same thing every time. ----

export const SAMPLE_MATCHES: PlaceMatch[] = [
	{
		name: 'Marrickville',
		region: 'New South Wales, Australia',
		latitude: -33.91,
		longitude: 151.16
	},
	{ name: 'Newtown', region: 'New South Wales, Australia', latitude: -33.9, longitude: 151.18 },
	{ name: 'Newtown', region: 'Wellington, New Zealand', latitude: -41.31, longitude: 174.78 }
];

/** The sample home's suburb, if one's been picked in Home settings. */
export const sampleWeather: { place: WeatherPlace | null } = { place: null };

export const sampleForecast = (place: string): Weather => ({
	place,
	now: 24,
	sky: 'Showers',
	high: 27,
	low: 18,
	rainChance: 60,
	headsUp: { kind: 'rain', text: 'Rain from 5pm' }
});

// ---- The home's suburb, kept on its row in households. ----

export interface HomeWeather {
	/** The suburb someone picked, or null while the weather follows the time zone. */
	picked: WeatherPlace | null;
	/** What Today shows the weather for until then: the time zone's city. */
	zoneCity: string | null;
}

export async function readHomeWeather(locals: App.Locals): Promise<HomeWeather> {
	const zoneCity = cityInZone(locals.home.timeZone);
	if (!locals.supabase) return { picked: sampleWeather.place, zoneCity };
	if (!locals.householdId) return { picked: null, zoneCity };
	const { data, error: problem } = await locals.supabase
		.from('households')
		.select('weather_place, weather_latitude, weather_longitude')
		.eq('id', locals.householdId)
		.maybeSingle();
	// Before the database has the columns (migration not yet pushed): the time zone's city.
	if (problem) {
		console.error('[weather] reading the home’s place', problem.code);
		return { picked: null, zoneCity };
	}
	const row = data as {
		weather_place: string | null;
		weather_latitude: number | string | null;
		weather_longitude: number | string | null;
	} | null;
	if (!row?.weather_place || row.weather_latitude === null || row.weather_longitude === null)
		return { picked: null, zoneCity };
	return {
		picked: {
			name: row.weather_place,
			latitude: Number(row.weather_latitude),
			longitude: Number(row.weather_longitude)
		},
		zoneCity
	};
}

/** Picks the home's suburb, or with null goes back to the time zone's city. Owners only. */
export async function setHomeWeather(
	locals: App.Locals,
	householdId: string,
	place: WeatherPlace | null
) {
	if (!locals.supabase) {
		sampleWeather.place = place;
		return { message: null };
	}
	const { data, error: problem } = await locals.supabase
		.from('households')
		.update({
			weather_place: place?.name ?? null,
			weather_latitude: place ? roughly(place.latitude) : null,
			weather_longitude: place ? roughly(place.longitude) : null
		})
		.eq('id', householdId)
		.select('id');
	if (problem) return { message: friendlyMessage(problem) };
	if (!data?.length) return { message: 'Only the home’s owner can change this.' };
	return { message: null };
}

/** Today's weather for the signed-in person's home, or null (no place, or Open-Meteo didn't answer). */
export async function homeForecast(locals: App.Locals, fetchFn: Fetch): Promise<Weather | null> {
	const { picked, zoneCity } = await readHomeWeather(locals);
	if (!locals.supabase) return sampleForecast(picked?.name ?? zoneCity ?? 'Sydney');
	try {
		const place = picked ?? (await placeFromZone(fetchFn, locals.home.timeZone));
		if (!place) return null;
		return await forecastFor(fetchFn, place, locals.home.timeZone);
	} catch (problem) {
		console.error('[weather]', problem instanceof Error ? problem.message : problem);
		return null;
	}
}
