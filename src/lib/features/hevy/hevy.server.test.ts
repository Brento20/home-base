import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({
	NOTES_KEY: btoa(String.fromCharCode(...new Uint8Array(32).map((_, index) => index + 7)))
}));
vi.mock('$app/env/private', () => env);
vi.mock('#lib/features/household/household.server.js', () => ({
	myId: (locals: { user?: { id: string } }) => locals.user?.id ?? 'me'
}));
const ai = vi.hoisted(() => ({
	answer: null as unknown,
	asked: [] as { system: string; content: unknown }[]
}));
vi.mock('#lib/server/ai.js', () => ({
	askForJson: async (ask: { system: string; content: unknown }) => {
		ai.asked.push(ask);
		return ai.answer;
	}
}));

const { connectHevy, myHevy, myHevyClient, sampleHevy, SAMPLE_EXERCISES } =
	await import('./hevy.server.js');
const { buildWorkout } = await import('./builder.server.js');

type Row = Record<string, unknown>;

/** Just enough of supabase-js for hevy_links, keyed by profile_id. */
function fakeDatabase(rows: Row[]) {
	return {
		from: () => {
			const filters: [string, unknown][] = [];
			let change: Row | null = null;
			let removing = false;
			const matching = () => rows.filter((row) => filters.every(([k, v]) => row[k] === v));
			const builder = {
				select: () => builder,
				eq: (key: string, value: unknown) => {
					filters.push([key, value]);
					return builder;
				},
				upsert: async (row: Row) => {
					const at = rows.findIndex((entry) => entry.profile_id === row.profile_id);
					if (at >= 0) rows[at] = { ...rows[at], ...row };
					else rows.push({ ...row });
					return { error: null };
				},
				update: (values: Row) => {
					change = values;
					return builder;
				},
				delete: () => {
					removing = true;
					return builder;
				},
				maybeSingle: async () => ({ data: matching()[0] ?? null, error: null }),
				then: (resolve: (value: { error: null }) => void) => {
					for (const row of matching()) {
						if (change) Object.assign(row, change);
						if (removing) rows.splice(rows.indexOf(row), 1);
					}
					resolve({ error: null });
				}
			};
			return builder;
		}
	};
}

const KEY = '1a2b3c4d-0000-4000-8000-123456789abc';

const hevyServer = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
	const path = new URL(String(url)).pathname;
	if ((init?.headers as Record<string, string>)?.['api-key'] !== KEY)
		return new Response('Unauthorized', { status: 401 });
	if (path === '/v1/user/info') return Response.json({ data: { username: 'brenton' } });
	if (path === '/v1/exercise_templates')
		return Response.json({
			page_count: 1,
			exercise_templates: [
				{ id: 'B', title: 'Bench Press (Barbell)', type: 'weight_reps', equipment: 'barbell' }
			]
		});
	return new Response('', { status: 404 });
}) as unknown as typeof fetch;

describe('connecting Hevy', () => {
	let rows: Row[];
	let locals: App.Locals;
	beforeEach(() => {
		rows = [];
		locals = {
			supabase: fakeDatabase(rows),
			user: { id: 'brenton' },
			home: { timeZone: 'Australia/Sydney' }
		} as unknown as App.Locals;
	});

	it('keeps the key sealed, never as typed, and opens it for its owner only', async () => {
		expect(await connectHevy(locals, ` ${KEY.toUpperCase()} `, hevyServer)).toEqual({
			message: null
		});
		expect(rows).toHaveLength(1);
		expect(rows[0].sealed_key).toMatch(/^enc:v1:/);
		expect(JSON.stringify(rows)).not.toContain(KEY);
		expect(rows[0]).toMatchObject({ profile_id: 'brenton', hevy_name: 'brenton' });
		expect(await myHevy(locals)).toMatchObject({ name: 'brenton', exercises: [{ id: 'B' }] });

		// Opened for its owner...
		const client = await myHevyClient(locals, hevyServer);
		expect(await client?.user()).toMatchObject({ name: 'brenton' });
		// ...but sealed to them: copied to someone else's row, it won't open.
		rows.push({ ...rows[0], profile_id: 'chris' });
		const chris = { ...locals, user: { id: 'chris' } } as unknown as App.Locals;
		expect(await myHevyClient(chris, hevyServer)).toBeNull();
	});

	it('says so when Hevy turns the key down, and keeps nothing', async () => {
		const result = await connectHevy(locals, '00000000-0000-4000-8000-000000000000', hevyServer);
		expect(result.message).toMatch(/didn’t accept that key/);
		expect(rows).toHaveLength(0);
	});

	it('catches a mistyped key before asking Hevy', async () => {
		vi.mocked(hevyServer).mockClear();
		expect((await connectHevy(locals, 'abc', hevyServer)).message).toMatch(/look like/);
		expect(hevyServer).not.toHaveBeenCalled();
	});
});

describe('building a workout (sample mode)', () => {
	const locals = {
		supabase: null,
		home: { timeZone: 'Australia/Sydney' }
	} as unknown as App.Locals;
	beforeEach(() => {
		sampleHevy.link = {
			name: 'sample',
			exercises: SAMPLE_EXERCISES,
			exercisesAt: new Date().toISOString()
		};
		ai.asked = [];
	});

	const ask = {
		text: 'push day',
		minutes: 45,
		kit: 'dumbbells' as const,
		goal: 'muscle' as const,
		avoid: 'left shoulder',
		useHistory: false
	};

	it('asks with only the gear there is and what to avoid, and checks the answer', async () => {
		ai.answer = {
			title: 'Push day',
			notes: '',
			exercises: [
				{
					templateId: '3601968B',
					warmupSets: 1,
					sets: 3,
					repMin: 8,
					repMax: 12,
					seconds: 0,
					restSeconds: 90,
					notes: ''
				},
				{
					templateId: '8CC9A0A0',
					warmupSets: 0,
					sets: 3,
					repMin: 12,
					repMax: 12,
					seconds: 0,
					restSeconds: 60,
					notes: ''
				},
				{
					templateId: 'NOT-REAL',
					warmupSets: 0,
					sets: 3,
					repMin: 10,
					repMax: 10,
					seconds: 0,
					restSeconds: 60,
					notes: ''
				}
			]
		};
		const workout = await buildWorkout(locals, ask);
		expect(workout?.exercises.map((exercise) => exercise.title)).toEqual([
			'Bench Press (Dumbbell)',
			'Push Up'
		]);
		const [{ system, content }] = ai.asked;
		expect(system).toContain('left shoulder');
		expect(content).toContain('3601968B | Bench Press (Dumbbell)');
		expect(content).not.toContain('Bench Press (Barbell)');
	});

	it('is nothing when the AI has no answer, or Hevy isn’t connected', async () => {
		ai.answer = null;
		expect(await buildWorkout(locals, ask)).toBeNull();
		sampleHevy.link = null;
		ai.answer = { title: 'x', notes: '', exercises: [] };
		expect(await buildWorkout(locals, ask)).toBeNull();
		expect(ai.asked).toHaveLength(1);
	});
});

describe('body measurements in Hevy', () => {
	it('adds today’s entry, or merges into it when one is there', async () => {
		const stored = new Map<string, Record<string, unknown>>();
		const server = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
			const path = new URL(String(url)).pathname;
			const body = init?.body ? JSON.parse(String(init.body)) : null;
			if (path === '/v1/body_measurements' && init?.method === 'POST') {
				if (stored.has(body.date)) return new Response('exists', { status: 409 });
				stored.set(body.date, body);
				return Response.json(body);
			}
			const date = path.split('/').at(-1)!;
			if (init?.method === 'PUT') {
				stored.set(date, { date, ...body });
				return Response.json({});
			}
			return stored.has(date) ? Response.json(stored.get(date)) : new Response('', { status: 404 });
		}) as unknown as typeof fetch;
		const { hevy } = await import('./hevy.server.js');
		const client = hevy(KEY, server, 'https://hevy.test');
		await client.saveBody('2026-12-15', { weight_kg: 82.4 });
		await client.saveBody('2026-12-15', { waist: 86 });
		expect(stored.get('2026-12-15')).toEqual({ date: '2026-12-15', weight_kg: 82.4, waist: 86 });
	});
});
