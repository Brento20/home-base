import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	cityInZone,
	dayLine,
	placeFromForm,
	readForecast,
	readMatches,
	skyFor
} from './weather.js';
import { forecastFor, forgetKept, placeFromZone, searchPlaces } from './weather.server.js';

const forecast = (over: Record<string, unknown> = {}) => ({
	current: { time: '2026-12-10T14:30', temperature_2m: 23.6 },
	daily: {
		time: ['2026-12-10'],
		weather_code: [80],
		temperature_2m_max: [27.2],
		temperature_2m_min: [18.4],
		precipitation_probability_max: [60]
	},
	...over
});

describe('reading a forecast', () => {
	it('rounds to whole degrees and names the sky', () => {
		expect(readForecast('Marrickville', forecast())).toEqual({
			place: 'Marrickville',
			now: 24,
			sky: 'Showers',
			high: 27,
			low: 18,
			rainChance: 60
		});
	});

	it('stretches the day’s range to take in now', () => {
		const late = forecast({ current: { temperature_2m: 29.4 } });
		expect(readForecast('Sydney', late)).toMatchObject({ now: 29, high: 29, low: 18 });
	});

	it('never shows negative zero', () => {
		const cold = forecast({ current: { temperature_2m: -0.3 } });
		expect(Object.is(readForecast('Thredbo', cold)!.now, -0)).toBe(false);
	});

	it('is nothing when the answer isn’t a forecast', () => {
		expect(readForecast('Sydney', { error: true, reason: 'Bad latitude' })).toBeNull();
		expect(readForecast('Sydney', null)).toBeNull();
		expect(readForecast('Sydney', forecast({ daily: {} }))).toBeNull();
	});

	it('keeps going without a sky or rain figure', () => {
		const sparse = forecast({
			daily: { temperature_2m_max: [20], temperature_2m_min: [10], weather_code: [42] }
		});
		expect(readForecast('Sydney', sparse)).toMatchObject({ sky: null, rainChance: null });
	});
});

describe('the sky in words', () => {
	it('says sunny by day and clear at night', () => {
		expect(skyFor(0)).toBe('Sunny');
		expect(skyFor(0, false)).toBe('Clear');
		expect(skyFor(95)).toBe('Storms');
		expect(skyFor(3)).toBe('Cloudy');
	});
});

describe('the line under the date', () => {
	const weather = { place: 'Sydney', now: 24, sky: 'Showers', high: 27, low: 18, rainChance: 60 };

	it('says the sky, the range and a real chance of rain', () => {
		expect(dayLine(weather)).toBe('Showers. High 27°, low 18°. 60% chance of rain.');
	});

	it('leaves out a small chance of rain and a missing sky', () => {
		expect(dayLine({ ...weather, sky: null, rainChance: 10 })).toBe('High 27°, low 18°.');
	});
});

describe('the city in a time zone', () => {
	it('takes the last part, with spaces', () => {
		expect(cityInZone('Australia/Sydney')).toBe('Sydney');
		expect(cityInZone('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
	});

	it('has none for UTC and the Etc zones', () => {
		expect(cityInZone('UTC')).toBeNull();
		expect(cityInZone('Etc/GMT+10')).toBeNull();
	});
});

describe('suburb search answers', () => {
	const answer = {
		results: [
			{
				name: 'Newtown',
				latitude: -41.3067,
				longitude: 174.7767,
				feature_code: 'PPLX',
				admin1: 'Wellington',
				country: 'New Zealand',
				timezone: 'Pacific/Auckland'
			},
			{
				name: 'Newtown',
				latitude: -33.8977,
				longitude: 151.1785,
				feature_code: 'PPLX',
				admin1: 'New South Wales',
				country: 'Australia',
				timezone: 'Australia/Sydney'
			},
			{ name: 'Newtown Creek', latitude: 1, longitude: 2, feature_code: 'STM' }
		]
	};

	it('puts places in the home’s time zone first and leaves out creeks', () => {
		expect(readMatches(answer, 'Australia/Sydney')).toEqual([
			{
				name: 'Newtown',
				region: 'New South Wales, Australia',
				latitude: -33.9,
				longitude: 151.18
			},
			{ name: 'Newtown', region: 'Wellington, New Zealand', latitude: -41.31, longitude: 174.78 }
		]);
	});

	it('is empty for no results', () => {
		expect(readMatches({}, 'Australia/Sydney')).toEqual([]);
		expect(readMatches(null, 'Australia/Sydney')).toEqual([]);
	});
});

describe('a picked place, as the form sends it', () => {
	const form = (fields: Record<string, string>) => {
		const data = new FormData();
		for (const [key, value] of Object.entries(fields)) data.set(key, value);
		return data;
	};

	it('rounds to about a kilometre', () => {
		expect(
			placeFromForm(form({ name: 'Marrickville', latitude: '-33.91123', longitude: '151.15521' }))
		).toEqual({ name: 'Marrickville', latitude: -33.91, longitude: 151.16 });
	});

	it('refuses what isn’t a place', () => {
		expect(placeFromForm(form({ name: '', latitude: '1', longitude: '1' }))).toBeNull();
		expect(placeFromForm(form({ name: 'X', latitude: '91', longitude: '1' }))).toBeNull();
		expect(placeFromForm(form({ name: 'X', latitude: '', longitude: '' }))).toBeNull();
		expect(placeFromForm(form({ name: 'X', latitude: 'north', longitude: '1' }))).toBeNull();
	});
});

describe('asking Open-Meteo', () => {
	beforeEach(() => forgetKept());

	const answering = (body: unknown, status = 200) =>
		vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

	it('sends only a rounded place and the home’s time zone', async () => {
		const fetchFn = answering(forecast());
		const place = { name: 'Marrickville', latitude: -33.911234, longitude: 151.155 };
		await forecastFor(fetchFn, place, 'Australia/Sydney');
		const url = new URL(vi.mocked(fetchFn).mock.calls[0][0] as string);
		expect(url.origin).toBe('https://api.open-meteo.com');
		expect(url.searchParams.get('latitude')).toBe('-33.91');
		expect(url.searchParams.get('longitude')).toBe('151.16');
		expect(url.searchParams.get('timezone')).toBe('Australia/Sydney');
		expect(url.search).not.toContain('Marrickville');
	});

	it('asks once for the same place while the answer is good', async () => {
		const fetchFn = answering(forecast());
		const place = { name: 'Sydney', latitude: -33.87, longitude: 151.21 };
		await forecastFor(fetchFn, place, 'Australia/Sydney');
		await forecastFor(fetchFn, place, 'Australia/Sydney');
		expect(fetchFn).toHaveBeenCalledTimes(1);
	});

	it('fails loudly on an error answer (Today then just goes without)', async () => {
		const place = { name: 'Sydney', latitude: -33.87, longitude: 151.21 };
		await expect(forecastFor(answering({}, 429), place, 'Australia/Sydney')).rejects.toThrow('429');
	});

	it('finds the time zone’s city', async () => {
		const fetchFn = answering({
			results: [
				{
					name: 'Sydney',
					latitude: -33.86785,
					longitude: 151.20732,
					feature_code: 'PPLA',
					admin1: 'New South Wales',
					country: 'Australia',
					timezone: 'Australia/Sydney'
				}
			]
		});
		expect(await placeFromZone(fetchFn, 'Australia/Sydney')).toMatchObject({
			name: 'Sydney',
			latitude: -33.87,
			longitude: 151.21
		});
		const url = new URL(vi.mocked(fetchFn).mock.calls[0][0] as string);
		expect(url.searchParams.get('name')).toBe('Sydney');
		expect(await placeFromZone(fetchFn, 'UTC')).toBeNull();
	});

	it('searches by name', async () => {
		const matches = await searchPlaces(answering({ results: [] }), 'Nowhere', 'Australia/Sydney');
		expect(matches).toEqual([]);
	});
});
