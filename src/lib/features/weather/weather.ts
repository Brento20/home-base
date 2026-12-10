/**
 * The weather where home is, kept small: the temperature now, and for the day its sky, high, low
 * and chance of rain. From Open-Meteo (open-meteo.com: free for non-commercial use, no key,
 * CC BY 4.0, so the app credits it wherever the forecast can be read in full).
 *
 * Where home is comes from Home settings (a suburb, saved to two decimal places, about a
 * kilometre), or, until someone picks one, the city in the home's time zone ("Australia/Sydney"
 * gives Sydney). No phone is ever asked for its location.
 */

/** A place the weather is for: its name and where it is, to about a kilometre. */
export interface WeatherPlace {
	name: string;
	latitude: number;
	longitude: number;
}

/** A suburb search's answer: the place, and the line under it ("New South Wales, Australia"). */
export interface PlaceMatch extends WeatherPlace {
	region: string;
}

export interface Weather {
	/** Where it's for: "Marrickville". */
	place: string;
	/** Now, rounded to a whole degree Celsius. */
	now: number;
	/** The day's sky in a word or two ("Showers"), or null for a code Open-Meteo hasn't used before. */
	sky: string | null;
	high: number;
	low: number;
	/** The day's highest chance of rain, 0 to 100, or null when there's no figure. */
	rainChance: number | null;
}

/** Two decimal places of a degree: about a kilometre, which is all a forecast needs. */
export const roughly = (degrees: number) => Math.round(degrees * 100) / 100;

/** "-0°" reads oddly: a whole degree, never negative zero. */
const whole = (value: number) => Math.round(value) || 0;

/**
 * WMO weather codes, as Open-Meteo sends them, in the few words Apple's Weather uses.
 * By day "Sunny", at night "Clear".
 */
export function skyFor(code: number, day = true): string | null {
	if (code === 0) return day ? 'Sunny' : 'Clear';
	if (code === 1) return day ? 'Mostly sunny' : 'Mostly clear';
	if (code === 2) return 'Partly cloudy';
	if (code === 3) return 'Cloudy';
	if (code === 45 || code === 48) return 'Fog';
	if (code >= 51 && code <= 55) return 'Drizzle';
	if (code === 56 || code === 57) return 'Freezing drizzle';
	if (code === 61 || code === 63) return 'Rain';
	if (code === 65) return 'Heavy rain';
	if (code === 66 || code === 67) return 'Freezing rain';
	if (code >= 71 && code <= 77) return 'Snow';
	if (code === 80 || code === 81) return 'Showers';
	if (code === 82) return 'Heavy showers';
	if (code === 85 || code === 86) return 'Snow showers';
	if (code === 95) return 'Storms';
	if (code === 96 || code === 99) return 'Storms with hail';
	return null;
}

const number = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) ? value : null;

/** Open-Meteo's forecast answer, read; null when it isn't one (an error, a changed shape). */
export function readForecast(place: string, body: unknown): Weather | null {
	if (!body || typeof body !== 'object') return null;
	const { current, daily } = body as {
		current?: Record<string, unknown>;
		daily?: Record<string, unknown[] | undefined>;
	};
	const now = number(current?.temperature_2m);
	const high = number(daily?.temperature_2m_max?.[0]);
	const low = number(daily?.temperature_2m_min?.[0]);
	if (now === null || high === null || low === null) return null;
	const code = number(daily?.weather_code?.[0]);
	const rain = number(daily?.precipitation_probability_max?.[0]);
	return {
		place,
		now: whole(now),
		sky: code === null ? null : skyFor(code),
		// Now can be past the forecast's high or low (a cool change, a warm night): the day's range
		// stretches to take it in, so the numbers never contradict each other.
		high: Math.max(whole(high), whole(now)),
		low: Math.min(whole(low), whole(now)),
		rainChance: rain === null ? null : Math.min(100, Math.max(0, Math.round(rain)))
	};
}

/** The line under the date, when the temperature is tapped: "Showers. High 27°, low 18°." */
export function dayLine(weather: Weather): string {
	const range = `High ${weather.high}°, low ${weather.low}°.`;
	const sky = weather.sky ? `${weather.sky}. ` : '';
	// Only when it's worth knowing: a 10% chance is noise.
	const rain =
		weather.rainChance !== null && weather.rainChance >= 30
			? ` ${weather.rainChance}% chance of rain.`
			: '';
	return sky + range + rain;
}

/** The city in a time zone's name: "Australia/Sydney" gives "Sydney"; "UTC" gives nothing. */
export function cityInZone(zone: string): string | null {
	const [region, ...rest] = zone.split('/');
	if (!rest.length || region === 'Etc') return null;
	return rest.at(-1)!.replaceAll('_', ' ');
}

/** Open-Meteo's place search answer, read: towns and suburbs only, best first. */
export function readMatches(body: unknown, homeZone: string): PlaceMatch[] {
	const results = (body as { results?: unknown[] } | null)?.results;
	if (!Array.isArray(results)) return [];
	const matches: (PlaceMatch & { here: boolean })[] = [];
	for (const result of results) {
		if (!result || typeof result !== 'object') continue;
		const entry = result as Record<string, unknown>;
		const latitude = number(entry.latitude);
		const longitude = number(entry.longitude);
		const name = typeof entry.name === 'string' ? entry.name.trim() : '';
		// Populated places (PPL, PPLA, PPLX for a suburb…), not rivers, parks or airports.
		const kind = typeof entry.feature_code === 'string' ? entry.feature_code : 'PPL';
		if (!name || latitude === null || longitude === null || !kind.startsWith('PPL')) continue;
		const region = [entry.admin1, entry.country]
			.filter((part): part is string => typeof part === 'string' && part.length > 0)
			.join(', ');
		matches.push({
			name: name.slice(0, 80),
			region,
			latitude: roughly(latitude),
			longitude: roughly(longitude),
			here: entry.timezone === homeZone
		});
	}
	// Places in the home's own time zone first ("Newtown" near Sydney before Newtown, Wellington).
	return matches
		.sort((a, b) => Number(b.here) - Number(a.here))
		.slice(0, 5)
		.map(({ name, region, latitude, longitude }) => ({ name, region, latitude, longitude }));
}

/** A place picked from the list, as the form sends it back; null if anything's off. */
export function placeFromForm(form: FormData): WeatherPlace | null {
	const name = String(form.get('name') ?? '').trim();
	const latitude = Number(form.get('latitude'));
	const longitude = Number(form.get('longitude'));
	if (!name || name.length > 80) return null;
	if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) return null;
	if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
	if (form.get('latitude') === '' || form.get('longitude') === '') return null;
	return { name, latitude: roughly(latitude), longitude: roughly(longitude) };
}
