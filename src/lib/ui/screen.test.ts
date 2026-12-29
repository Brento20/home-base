import * as devalue from 'devalue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ browser: true, version: 'test' }));
const navigation = vi.hoisted(() => ({ invalidate: vi.fn(async (_key: string) => {}) }));
vi.mock('$app/env', () => env);
vi.mock('$app/navigation', () => navigation);
vi.mock('$app/state', () => ({ navigating: { complete: null } }));

const { FIRST_VISIT_MS, screen, warmScreens } = await import('./screen.js');
const { queryClient, staleDomains } = await import('#lib/data/client.js');

type Pieces = Record<string, unknown>;

/** A server that answers /data after `ms`, from `pieces` (a function, to change between calls). */
function server(pieces: () => Pieces, ms = 0) {
	const calls: string[][] = [];
	const fetcher = vi.fn(async (input: string) => {
		const keys = decodeURIComponent(
			new URL(input, 'https://home.test').searchParams.get('d')!
		).split(',');
		calls.push(keys);
		await new Promise((resolve) => setTimeout(resolve, ms));
		const all = pieces();
		const body = Object.fromEntries(
			keys.map((key) => [key, key in all ? { value: all[key] } : { failed: 500 }])
		);
		return new Response(devalue.stringify(body), { status: 200 });
	});
	return { fetcher: fetcher as unknown as typeof fetch, calls };
}

const context = {
	me: { id: 'me' },
	household: { members: [] },
	display: { settleNudge: 0 }
};

function event(path: string, fetcher: typeof fetch) {
	const url = new URL(path, 'https://home.test');
	return {
		url,
		fetch: fetcher,
		depends: vi.fn(),
		parent: async () => context,
		route: { id: `/(app)${url.pathname}` }
	} as unknown as Parameters<typeof screen>[0];
}

const isPromise = (value: unknown) => typeof (value as Promise<unknown>)?.then === 'function';

const groups = [
	{ id: 'g1', personal: false, myDebts: [] },
	{ id: 'mine', personal: true, myDebts: [] }
];
const money = (): Pieces => ({
	'money:groups': groups,
	'money:personal': { id: 'mine', monthCents: 1200 },
	'goals:mine': null
});

describe('screen', () => {
	beforeEach(() => {
		vi.useRealTimers();
		navigation.invalidate.mockClear();
		queryClient.clear();
	});

	it('a first visit that answers quickly arrives whole, in one request', async () => {
		const { fetcher, calls } = server(money, 5);
		const data = await screen(event('/money', fetcher), 'money');
		expect(data).toEqual({
			screen: {
				groups: [groups[0]],
				personal: { id: 'mine', monthCents: 1200 },
				goal: null,
				pots: []
			}
		});
		expect(calls).toEqual([['goals:mine', 'money:groups', 'money:personal']]);
	});

	it('back to a tab a moment later: from the phone, nothing sent', async () => {
		const { fetcher, calls } = server(money);
		await screen(event('/money', fetcher), 'money');
		const again = await screen(event('/money', fetcher), 'money');
		expect(isPromise(again.screen)).toBe(false);
		expect(calls).toHaveLength(1);
	});

	it('a stale copy shows at once, is fetched behind it, and reloads the tab only if it changed', async () => {
		let cents = 1200;
		const { fetcher, calls } = server(() => ({
			'money:groups': groups,
			'money:personal': { id: 'mine', monthCents: cents },
			'goals:mine': null
		}));
		await screen(event('/money', fetcher), 'money');
		await queryClient.invalidateQueries({ refetchType: 'none' });
		// Stale by time, not changed by a save: emulate by ageing the copies.
		for (const query of queryClient.getQueryCache().getAll())
			query.setState({ isInvalidated: false, dataUpdatedAt: Date.now() - 10 * 60_000 });

		const same = await screen(event('/money', fetcher), 'money');
		expect(isPromise(same.screen)).toBe(false);
		await vi.waitFor(() => expect(calls).toHaveLength(2));
		await new Promise((resolve) => setTimeout(resolve, 5));
		expect(navigation.invalidate).not.toHaveBeenCalled();

		for (const query of queryClient.getQueryCache().getAll())
			query.setState({ dataUpdatedAt: Date.now() - 10 * 60_000 });
		cents = 5000;
		await screen(event('/money', fetcher), 'money');
		await vi.waitFor(() => expect(navigation.invalidate).toHaveBeenCalledWith('screen:money'));
	});

	it('after a save, the data it changed arrives fresh rather than from the copy', async () => {
		let cents = 1200;
		const { fetcher } = server(() => ({
			'money:groups': groups,
			'money:personal': { id: 'mine', monthCents: cents },
			'goals:mine': null
		}));
		await screen(event('/money', fetcher), 'money');
		cents = 3400;
		await staleDomains(['money']);
		const data = await screen(event('/money', fetcher), 'money');
		expect(isPromise(data.screen)).toBe(true);
		expect((await data.screen).personal).toEqual({ id: 'mine', monthCents: 3400 });
	});

	it('tabs that share data share the copy: Home after Today asks only for what Today lacked', async () => {
		const all: Pieces = {
			'plans:upcoming': [],
			'tasks:week': [],
			'lists:active': [],
			scores: { week: [], allTime: [] },
			'money:groups': [],
			'goals:mine': null,
			start: null,
			notes: [],
			notifications: [],
			binchicken: null
		};
		const { fetcher, calls } = server(() => all);
		await screen(event('/', fetcher), 'today');
		await screen(event('/home', fetcher), 'home');
		expect(calls).toHaveLength(2);
		expect(calls[1]).toEqual(['goals:home', 'notes', 'notifications']);
	});

	it('a slow first visit draws its outline, with the data on its way', async () => {
		const { fetcher } = server(
			() => ({ 'lists:active': [], 'tasks:dinners': 2 }),
			FIRST_VISIT_MS * 3
		);
		const data = await screen(event('/lists', fetcher), 'lists');
		expect(data.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		expect(isPromise(data.screen)).toBe(true);
		expect(await data.screen).toEqual({ lists: [], dinners: 2 });
	});

	it('a piece that fails makes its part fail, for the page to say so', async () => {
		const { fetcher: failing } = server(() => ({}), FIRST_VISIT_MS * 2);
		const data = await screen(event('/lists/tasks', failing), 'tasks');
		await expect(data.screen).rejects.toThrow();
	});

	it('fetches every tab ahead in one request, only what the phone lacks', async () => {
		const { fetcher, calls } = server(() => new Proxy({}, { has: () => true, get: () => [] }));
		vi.stubGlobal('fetch', fetcher);
		await warmScreens();
		await warmScreens();
		expect(calls).toHaveLength(1);
		expect(calls[0]).toContain('tasks:open');
		expect(calls[0]).toContain('money:personal');
		expect(calls[0].some((key) => key.startsWith('plans:month:'))).toBe(false);
		vi.unstubAllGlobals();
	});

	it('fetches the month ahead too when Plans was left on it', async () => {
		const { fetcher, calls } = server(() => new Proxy({}, { has: () => true, get: () => [] }));
		vi.stubGlobal('fetch', fetcher);
		vi.stubGlobal('document', { cookie: 'plans-view=calendar' });
		await warmScreens();
		expect(calls[0].filter((key) => key.startsWith('plans:month:'))).toHaveLength(1);
		vi.unstubAllGlobals();
	});
});
