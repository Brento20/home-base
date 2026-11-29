import * as devalue from 'devalue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ browser: true }));
const navigation = vi.hoisted(() => ({ invalidate: vi.fn(async (_key: string) => {}) }));
vi.mock('$app/env', () => env);
vi.mock('$app/navigation', () => navigation);

const { FIRST_VISIT_MS, screen, warmScreens } = await import('./screen.js');

/** A server that answers each screen after `ms`, with `body`. */
function server(body: (path: string) => unknown, ms = 0) {
	const calls: string[] = [];
	const fetcher = vi.fn(async (input: string) => {
		calls.push(input);
		await new Promise((resolve) => setTimeout(resolve, ms));
		return new Response(devalue.stringify(body(input)), { status: 200 });
	});
	return { fetcher: fetcher as unknown as typeof fetch, calls };
}

function event(path: string, fetcher: typeof fetch) {
	const url = new URL(path, 'https://home.test');
	return { url, fetch: fetcher, depends: vi.fn() } as unknown as Parameters<typeof screen>[0];
}

const isPromise = (value: unknown) => typeof (value as Promise<unknown>)?.then === 'function';

describe('screen', () => {
	beforeEach(() => {
		vi.useRealTimers();
		navigation.invalidate.mockClear();
	});

	it('a first visit that answers quickly arrives whole', async () => {
		const { fetcher, calls } = server(() => ({ screen: { groups: [1] } }), 5);
		const data = await screen(event('/money', fetcher), 'money');
		expect(data).toEqual({ screen: { groups: [1] } });
		expect(calls).toEqual(['/screen/money']);
	});

	it('a slow first visit shows placeholders after a moment, then fills in', async () => {
		const { fetcher } = server(
			() => ({ screen: { lists: [], dinners: 2 }, today: '2026-12-01' }),
			400
		);
		const started = Date.now();
		const data = await screen(event('/lists', fetcher), 'lists');
		expect(Date.now() - started).toBeLessThan(FIRST_VISIT_MS + 150);
		expect(isPromise(data.screen)).toBe(true);
		expect(typeof data.today).toBe('string');
		expect(await data.screen).toEqual({ lists: [], dinners: 2 });
	});

	it('back to a screen it has a copy of: at once, however slow the server', async () => {
		const first = server(() => ({ screen: { notes: ['a'] } }));
		await screen(event('/home', first.fetcher), 'home');

		const slow = server(() => ({ screen: { notes: ['a', 'b'] } }), 2_000);
		const started = Date.now();
		const data = await screen(event('/home', slow.fetcher), 'home');
		expect(Date.now() - started).toBeLessThan(50);
		expect(isPromise(data.screen)).toBe(true);
	});

	it('fetched ahead counts as a copy', async () => {
		const { fetcher } = server((path) => ({ screen: { tasks: [path] }, today: '2026-12-01' }));
		vi.stubGlobal('fetch', fetcher);
		await warmScreens(['tasks']);
		vi.unstubAllGlobals();

		const slow = server(() => ({ screen: { tasks: [] }, today: '2026-12-01' }), 2_000);
		const started = Date.now();
		const data = await screen(event('/lists/tasks', slow.fetcher), 'tasks');
		expect(Date.now() - started).toBeLessThan(50);
		expect(isPromise(data.screen)).toBe(true);
	});

	it('Plans opens at once even on a first visit: the way this phone last saw it', async () => {
		const plans = server(
			(path) =>
				path.includes('month') || path.includes('cal')
					? { view: 'calendar', month: '2027-01', entries: { plans: [], dinners: [] } }
					: { view: 'list', list: { plans: [], hasMore: false } },
			400
		);
		let started = Date.now();
		const tab = await screen(event('/plans?first=1', plans.fetcher), 'plans');
		expect(Date.now() - started).toBeLessThan(FIRST_VISIT_MS + 150);
		expect(tab.view).toBe('list');
		expect(isPromise((tab as { list: unknown }).list)).toBe(true);

		started = Date.now();
		const month = await screen(event('/plans?view=calendar&month=2027-01', plans.fetcher), 'plans');
		expect(Date.now() - started).toBeLessThan(FIRST_VISIT_MS + 150);
		expect(month).toMatchObject({ view: 'calendar', month: '2027-01' });
		expect(isPromise((month as { entries: unknown }).entries)).toBe(true);

		// Guessed list, but it's the month: loads again once the answer says so.
		navigation.invalidate.mockClear();
		await screen(event('/plans?cal=1', plans.fetcher), 'plans');
		await new Promise((resolve) => setTimeout(resolve, 450));
		expect(navigation.invalidate).toHaveBeenCalledWith('screen:plans');
	});

	it('a copy that no longer matches (the other view) loads again from the fresh one', async () => {
		const list = server(() => ({ view: 'list', list: { plans: [], hasMore: false } }));
		await screen(event('/plans?x=1', list.fetcher), 'plans');

		const calendar = server(() => ({
			view: 'calendar',
			month: '2026-12',
			entries: { plans: [], dinners: [] }
		}));
		const data = await screen(event('/plans?x=1', calendar.fetcher), 'plans');
		expect(data.view).toBe('list');
		await new Promise((resolve) => setTimeout(resolve, 10));
		expect(navigation.invalidate).toHaveBeenCalledWith('screen:plans');
	});

	it("a failure reaches the page's copy as a rejection, not an error", async () => {
		const good = server(() => ({ screen: { groups: [] } }));
		await screen(event('/money?y=1', good.fetcher), 'money');
		const broken = vi.fn(async () => new Response('nope', { status: 500 }));
		const data = await screen(event('/money?y=1', broken as unknown as typeof fetch), 'money');
		await expect(data.screen).rejects.toThrow(/500/);
	});

	it('on the server, everything is waited for', async () => {
		env.browser = false;
		try {
			const { fetcher } = server(() => ({ screen: { groups: [2] } }), 300);
			const data = await screen(event('/money?z=1', fetcher), 'money');
			expect(data).toEqual({ screen: { groups: [2] } });
		} finally {
			env.browser = true;
		}
	});
});
