import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Syncing from Hevy against a stand-in database: a sync that fails part-way is tried again from
 * the same place, and a workout never moves the targets twice.
 */
vi.mock('$app/env/private', () => ({ NOTES_KEY: '' }));
vi.mock('#lib/features/household/household.server.js', () => ({
	myId: () => 'me',
	getHouseholdId: async () => 'home'
}));
vi.mock('#lib/server/ai.js', () => ({ aiConfigured: false, askForJson: async () => null }));
vi.mock('./sessions.server.js', () => ({
	scheduleSessions: async () => {},
	tickFromHevy: async () => 0,
	clearSessions: async () => {}
}));
const hevy = vi.hoisted(() => ({ exercises: vi.fn(), client: {} as Record<string, unknown> }));
vi.mock('#lib/features/hevy/hevy.server.js', async (original) => ({
	...(await original<Record<string, unknown>>()),
	myHevy: async () => ({ username: 'me' }),
	myHevyClient: async () => hevy.client,
	myExercises: hevy.exercises
}));

const { SAMPLE_EXERCISES } = await import('#lib/features/hevy/hevy.server.js');
const { cleanSet } = await import('#lib/features/hevy/workout.js');
const { syncWorkouts } = await import('./training.server.js');

const BENCH = '79D0BB3A';
const STARTED = '2026-12-01T00:00:00.000Z';
const db = {
	syncedAt: STARTED,
	reviews: new Map<string, unknown>(),
	plan: {} as {
		assessed?: string[];
		sessions: { workout: { exercises: { sets: { weightKg: number }[] }[] } }[];
	},
	failPlan: false
};

/** Just enough of the database client for a sync: each query answers when it's awaited. */
function from(table: string) {
	let change: Record<string, unknown> | null = null;
	const eq: Record<string, unknown> = {};
	const answer = () => {
		if (table === 'hevy_links') {
			if (change?.synced_at) db.syncedAt = change.synced_at as string;
			return { data: { synced_at: db.syncedAt }, error: null };
		}
		if (table === 'training_blocks') {
			if (change) {
				if (db.failPlan) return { data: null, error: { code: '08006', message: 'gone' } };
				db.plan = change.plan as typeof db.plan;
			}
			return {
				data: [
					{
						id: 'b',
						title: 'Block',
						status: 'active',
						starts_on: '2026-12-01',
						weeks: 5,
						plan: db.plan
					}
				],
				error: null
			};
		}
		if (change?.review) db.reviews.set(eq.id as string, change.review);
		return { data: [...db.reviews.keys()].map((id) => ({ id })), error: null };
	};
	const query: Record<string, unknown> = {
		update: (value: Record<string, unknown>) => ((change = value), query),
		eq: (column: string, value: unknown) => ((eq[column] = value), query),
		then: (done: (value: unknown) => unknown) => Promise.resolve(answer()).then(done)
	};
	for (const step of ['select', 'upsert', 'delete', 'in', 'not', 'order', 'limit', 'maybeSingle'])
		query[step] = () => query;
	return query;
}
const locals = { supabase: { from } } as unknown as App.Locals;
const bench = () => db.plan.sessions[0].workout.exercises[0].sets[0].weightKg;

beforeEach(() => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	const set = { type: 'normal', weight_kg: 70, reps: 8 };
	Object.assign(db, { syncedAt: STARTED, failPlan: false });
	db.reviews.clear();
	db.plan = {
		why: '',
		progress: {},
		sessions: [
			{
				key: 'a',
				title: 'Upper',
				weekday: 1,
				routineId: 'r1',
				workout: {
					title: 'Upper',
					notes: '',
					exercises: [
						{
							templateId: BENCH,
							title: 'Bench Press (Barbell)',
							kind: 'weight_reps',
							restSeconds: 150,
							notes: '',
							sets: [
								cleanSet({ weightKg: 70, repMin: 6, repMax: 8 }, 'weight_reps'),
								cleanSet({ weightKg: 70, repMin: 6, repMax: 8 }, 'weight_reps')
							]
						}
					]
				}
			}
		]
	} as unknown as typeof db.plan;
	hevy.exercises.mockReset().mockResolvedValue(SAMPLE_EXERCISES);
	hevy.client = {
		updateRoutine: async () => {},
		eventsPage: async () => ({
			pages: 1,
			events: [
				{
					type: 'updated',
					workout: {
						id: 'w1',
						title: 'Upper',
						routine_id: 'r1',
						start_time: '2026-12-10T07:00:00Z',
						end_time: '2026-12-10T08:00:00Z',
						exercises: [{ exercise_template_id: BENCH, title: 'Bench', sets: [set, set] }]
					}
				}
			]
		})
	};
});

describe('syncing from Hevy', () => {
	it('moves the targets on, keeps the review, then marks the sync done', async () => {
		await syncWorkouts(locals, { force: true });
		expect(bench()).toBeGreaterThan(70);
		expect(db.reviews.has('w1')).toBe(true);
		expect(db.syncedAt).not.toBe(STARTED);
	});

	it('starts from the same place next time if Hevy or the save fails part-way', async () => {
		hevy.exercises.mockRejectedValueOnce(new Error('Hevy is down'));
		await expect(syncWorkouts(locals, { force: true })).rejects.toThrow();
		expect(db.syncedAt).toBe(STARTED);

		db.failPlan = true;
		await expect(syncWorkouts(locals, { force: true })).rejects.toBeTruthy();
		expect(db.syncedAt).toBe(STARTED);
		expect(db.reviews.size).toBe(0);

		db.failPlan = false;
		await syncWorkouts(locals, { force: true });
		expect(bench()).toBeGreaterThan(70);
	});

	it('never counts a workout twice, even if its review was lost', async () => {
		await syncWorkouts(locals, { force: true });
		const after = bench();
		db.reviews.clear();
		await syncWorkouts(locals, { force: true });
		expect(bench()).toBe(after);
		expect(db.plan.assessed).toEqual(['w1']);
	});
});
