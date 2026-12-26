import { expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ MAP_SEARCH_URL: '' }));

const { findOnMap } = await import('./map-pin.server.js');

const market = { name: 'Carriageworks', address: '245 Wilson St, Eveleigh NSW 2015' };
const answering = (body: unknown, status = 200) =>
	vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
const building = [{ lat: '-33.8939', lon: '151.1916', place_rank: 30 }];

it('finds the building, sending its address and nothing else', async () => {
	const fetchFn = answering(building);
	expect(await findOnMap(market, 'AU', fetchFn)).toEqual({
		latitude: -33.8939,
		longitude: 151.1916
	});
	const [url, options] = fetchFn.mock.calls[0];
	expect(Object.fromEntries((url as URL).searchParams)).toEqual({
		q: market.address,
		format: 'jsonv2',
		limit: '1',
		countrycodes: 'au'
	});
	// OpenStreetMap refuses apps that don't say who they are.
	expect(new Headers(options?.headers).get('user-agent')).toBeTruthy();
});

it('has no pin rather than a vague one, or when the search is down', async () => {
	expect(await findOnMap(market, 'AU', answering([{ ...building[0], place_rank: 26 }]))).toBeNull();
	expect(await findOnMap(market, 'AU', answering([]))).toBeNull();
	expect(await findOnMap(market, 'AU', answering({}, 503))).toBeNull();
	expect(
		await findOnMap(
			market,
			'AU',
			vi.fn(async () => {
				throw new Error('timeout');
			})
		)
	).toBeNull();
});

it('asks nothing without a street number, or when it’s turned off', async () => {
	const fetchFn = answering(building);
	expect(await findOnMap({ name: 'Bondi', address: 'Bondi Beach' }, 'AU', fetchFn)).toBeNull();
	expect(await findOnMap(market, 'AU', fetchFn, 'off')).toBeNull();
	expect(fetchFn).not.toHaveBeenCalled();
});
