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

/** The one thing worth knowing today, if there is one: the line under the date. */
export interface HeadsUp {
	kind: 'storm' | 'snow' | 'rain' | 'heat' | 'wind';
	/** "Rain from 5pm", "Storms now", "Hot one, 37°". */
	text: string;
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
	/** Rain on its way, a storm, a hot or gusty day: null on an ordinary one (most days). */
	headsUp: HeadsUp | null;
}

/** A hot day (Australia's Bureau calls 35° and up hot) and a day you'd bring the washing in. */
export const HOT_FROM = 35;
export const GUSTY_FROM_KMH = 60;

/** Odds an hour is wet: at least this likely, or rain in the forecast at a lower bar. */
const WET_CHANCE = 60;
const WET_WITH_RAIN_CODE = 40;

const isRainCode = (code: number | null) =>
	code !== null && ((code >= 51 && code <= 67) || (code >= 80 && code <= 82));
const isSnowCode = (code: number | null) =>
	code !== null && ((code >= 71 && code <= 77) || code === 85 || code === 86);
const isStormCode = (code: number | null) => code !== null && code >= 95;

/** "5pm", "midday", "9am": how people say an hour. */
export function hourName(hour: number): string {
	if (hour === 0) return 'midnight';
	if (hour === 12) return 'midday';
	return hour < 12 ? `${hour}am` : `${hour - 12}pm`;
}

interface Hour {
	hour: number;
	code: number | null;
	chance: number | null;
}

/**
 * The line under the date, from the rest of today's hours (from this hour on): a storm, snow or
 * rain first, as they change plans; then a hot day; then a gusty one. Nothing on an ordinary day.
 */
export function headsUpFrom(
	hours: Hour[],
	day: { high: number; gusts: number | null }
): HeadsUp | null {
	const timed = (kind: HeadsUp['kind'], word: string, is: (hour: Hour) => boolean) => {
		const start = hours.findIndex(is);
		if (start < 0) return null;
		if (start > 0) return { kind, text: `${word} from ${hourName(hours[start].hour)}` };
		const stops = hours.findIndex((hour, index) => index > 0 && !is(hour));
		if (stops < 0) return { kind, text: hours.length > 1 ? `${word} all day` : `${word} now` };
		return { kind, text: `${word} until ${hourName(hours[stops].hour)}` };
	};
	const chance = (hour: Hour) => hour.chance ?? 100;
	return (
		timed('storm', 'Storms', (hour) => isStormCode(hour.code) && chance(hour) >= 30) ??
		timed('snow', 'Snow', (hour) => isSnowCode(hour.code) && chance(hour) >= WET_WITH_RAIN_CODE) ??
		timed(
			'rain',
			'Rain',
			(hour) =>
				(hour.chance ?? 0) >= WET_CHANCE ||
				(isRainCode(hour.code) && chance(hour) >= WET_WITH_RAIN_CODE)
		) ??
		(day.high >= HOT_FROM ? { kind: 'heat', text: `Hot one, ${day.high}°` } : null) ??
		(day.gusts !== null && day.gusts >= GUSTY_FROM_KMH
			? { kind: 'wind', text: `Gusty, up to ${Math.round(day.gusts)} km/h` }
			: null)
	);
}

/** The forecast's hours from the current one to the end of the day, in the home's time. */
function hoursLeft(
	nowTime: unknown,
	hourly: Record<string, unknown[] | undefined> | undefined
): Hour[] {
	const times = hourly?.time;
	if (typeof nowTime !== 'string' || !Array.isArray(times)) return [];
	const thisHour = nowTime.slice(0, 13); // "2026-12-10T14"
	const today = nowTime.slice(0, 10);
	const hours: Hour[] = [];
	times.forEach((time, index) => {
		if (typeof time !== 'string' || time.slice(0, 10) !== today || time.slice(0, 13) < thisHour)
			return;
		hours.push({
			hour: Number(time.slice(11, 13)),
			code: number(hourly?.weather_code?.[index]),
			chance: number(hourly?.precipitation_probability?.[index])
		});
	});
	return hours;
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
	const { current, daily, hourly } = body as {
		current?: Record<string, unknown>;
		daily?: Record<string, unknown[] | undefined>;
		hourly?: Record<string, unknown[] | undefined>;
	};
	const now = number(current?.temperature_2m);
	const high = number(daily?.temperature_2m_max?.[0]);
	const low = number(daily?.temperature_2m_min?.[0]);
	if (now === null || high === null || low === null) return null;
	const code = number(daily?.weather_code?.[0]);
	const rain = number(daily?.precipitation_probability_max?.[0]);
	// Now can be past the forecast's high or low (a cool change, a warm night): the day's range
	// stretches to take it in, so the numbers never contradict each other.
	const dayHigh = Math.max(whole(high), whole(now));
	return {
		place,
		now: whole(now),
		sky: code === null ? null : skyFor(code),
		high: dayHigh,
		low: Math.min(whole(low), whole(now)),
		rainChance: rain === null ? null : Math.min(100, Math.max(0, Math.round(rain))),
		headsUp: headsUpFrom(hoursLeft(current?.time, hourly), {
			high: dayHigh,
			gusts: number(daily?.wind_gusts_10m_max?.[0])
		})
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

/**
 * A plan's weather, in a line: the sky and temperature at its hour ("Clear, 19° at 7pm."), or
 * the day's high for an all-day plan, then the one thing worth doing about it, if anything:
 * storms, rain, a hot day, a cool evening. Nothing to add on a mild, dry one.
 */
export function planWeatherLine(
	hour: number | null,
	code: number | null,
	temperature: number,
	rainChance: number | null
): string {
	const night = hour !== null && (hour >= 19 || hour < 6);
	const sky = code === null ? null : skyFor(code, !night);
	const degrees = `${whole(temperature)}°`;
	const at = hour === null ? '' : ` at ${hourName(hour)}`;
	const first = sky ? `${sky}, ${degrees}${at}.` : `${degrees}${at}.`;
	const wet = isRainCode(code) || (rainChance !== null && rainChance >= 50);
	const advice = isStormCode(code)
		? ' Storms about.'
		: wet
			? ' Bring an umbrella.'
			: whole(temperature) >= 30
				? ' Find some shade.'
				: whole(temperature) <= 16
					? ' Bring a layer.'
					: '';
	return first + advice;
}

/** Open-Meteo's forecast for one day, read for a plan at `hour` (null: all day). */
export function readPlanForecast(body: unknown, hour: number | null): string | null {
	if (!body || typeof body !== 'object') return null;
	const { daily, hourly } = body as {
		daily?: Record<string, unknown[] | undefined>;
		hourly?: Record<string, unknown[] | undefined>;
	};
	if (hour === null) {
		const high = number(daily?.temperature_2m_max?.[0]);
		if (high === null) return null;
		return planWeatherLine(
			null,
			number(daily?.weather_code?.[0]),
			high,
			number(daily?.precipitation_probability_max?.[0])
		);
	}
	const temperature = number(hourly?.temperature_2m?.[hour]);
	if (temperature === null) return null;
	return planWeatherLine(
		hour,
		number(hourly?.weather_code?.[hour]),
		temperature,
		number(hourly?.precipitation_probability?.[hour])
	);
}

/** An address's suburb: its last part, without the state and postcode. */
export function suburbOf(address: string) {
	const parts = address
		.split(',')
		.map((part) => part.trim())
		.filter((part) => part && !/^australia$/i.test(part));
	return (parts.at(-1) ?? '')
		.replace(/\b(NSW|VIC|QLD|SA|WA|TAS|NT|ACT)\b/g, '')
		.replace(/\b\d{4}\b/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}
