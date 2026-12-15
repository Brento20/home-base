import { describe, expect, it, vi } from 'vitest';
import {
	choosable,
	draftFromAnswer,
	recentTraining,
	startingWeight,
	type BuildAnswer
} from './builder.js';
import { catalogEntry, cleanKey, hevy, HevyError, SAMPLE_EXERCISES } from './hevy.server.js';
import {
	cleanSet,
	cleanWorkout,
	minutesFor,
	routineBody,
	setsLine,
	type Workout
} from './workout.js';

const catalog = new Map(SAMPLE_EXERCISES.map((exercise) => [exercise.id, exercise]));
const BENCH = '79D0BB3A';
const PLANK = 'C6C9B8A0';
const PULL_UP = '1B2B1E7C';
const CURL = '37FCC2BB';

describe('a set', () => {
	it('keeps only the numbers its kind has', () => {
		expect(cleanSet({ weightKg: 60, reps: 8, seconds: 30, metres: 100 }, 'weight_reps')).toEqual({
			type: 'normal',
			weightKg: 60,
			reps: 8,
			repMin: null,
			repMax: null,
			seconds: null,
			metres: null
		});
		expect(cleanSet({ weightKg: 60, reps: 8, seconds: 45 }, 'duration')).toMatchObject({
			weightKg: null,
			reps: null,
			seconds: 45
		});
	});

	it('reads a range, turns it round when backwards, and folds a range of one', () => {
		expect(cleanSet({ repMin: 12, repMax: 8 }, 'weight_reps')).toMatchObject({
			reps: null,
			repMin: 8,
			repMax: 12
		});
		expect(cleanSet({ repMin: 10, repMax: 10 }, 'weight_reps')).toMatchObject({
			reps: 10,
			repMin: null,
			repMax: null
		});
	});

	it('rounds weight to a quarter kilo and refuses silly numbers', () => {
		expect(cleanSet({ weightKg: 22.6 }, 'weight_reps').weightKg).toBe(22.5);
		expect(cleanSet({ weightKg: -5, reps: 0 }, 'weight_reps')).toMatchObject({
			weightKg: null,
			reps: null
		});
		expect(cleanSet({ weightKg: 9000 }, 'weight_reps').weightKg).toBeNull();
		expect(cleanSet({ type: 'superset' }, 'weight_reps').type).toBe('normal');
	});
});

describe('a workout from a form', () => {
	it('takes names and kinds from the exercise list, never from what was sent', () => {
		const workout = cleanWorkout(
			{
				title: '  Push day ',
				exercises: [
					{ templateId: BENCH, title: 'Something else', kind: 'duration', sets: [{ reps: 8 }] },
					{ templateId: 'MADE-UP', title: 'Nope', sets: [{ reps: 8 }] }
				]
			},
			catalog
		);
		expect(workout?.title).toBe('Push day');
		expect(workout?.exercises).toHaveLength(1);
		expect(workout?.exercises[0]).toMatchObject({
			title: 'Bench Press (Barbell)',
			kind: 'weight_reps',
			restSeconds: 90
		});
	});

	it('is nothing without a title or an exercise Hevy has', () => {
		expect(cleanWorkout({ title: '', exercises: [{ templateId: BENCH }] }, catalog)).toBeNull();
		expect(cleanWorkout({ title: 'Legs', exercises: [{ templateId: 'X' }] }, catalog)).toBeNull();
		expect(cleanWorkout('nonsense', catalog)).toBeNull();
	});

	it('gives an exercise with no sets one to start', () => {
		const workout = cleanWorkout({ title: 'Core', exercises: [{ templateId: PLANK }] }, catalog);
		expect(workout?.exercises[0].sets).toHaveLength(1);
	});
});

const pushDay: Workout = {
	title: 'Push day',
	notes: '',
	exercises: [
		{
			templateId: BENCH,
			title: 'Bench Press (Barbell)',
			kind: 'weight_reps',
			restSeconds: 120,
			notes: 'Pause on the chest',
			sets: [
				{ ...cleanSet({ type: 'warmup', weightKg: 40, reps: 10 }, 'weight_reps') },
				{ ...cleanSet({ weightKg: 70, repMin: 6, repMax: 8 }, 'weight_reps') },
				{ ...cleanSet({ weightKg: 70, repMin: 6, repMax: 8 }, 'weight_reps') }
			]
		},
		{
			templateId: PLANK,
			title: 'Plank',
			kind: 'duration',
			restSeconds: 60,
			notes: '',
			sets: [cleanSet({ seconds: 60 }, 'duration'), cleanSet({ seconds: 60 }, 'duration')]
		}
	]
};

describe('as Hevy takes it', () => {
	it('makes a routine body with template ids, sets and rep ranges', () => {
		const body = routineBody(pushDay);
		expect(body.routine).toMatchObject({ title: 'Push day', folder_id: null, notes: null });
		expect(body.routine.exercises[0]).toMatchObject({
			exercise_template_id: BENCH,
			rest_seconds: 120,
			notes: 'Pause on the chest'
		});
		expect(body.routine.exercises[0].sets[1]).toEqual({
			type: 'normal',
			weight_kg: 70,
			reps: null,
			distance_meters: null,
			duration_seconds: null,
			rep_range: { start: 6, end: 8 }
		});
		expect(body.routine.exercises[1].sets[0]).toMatchObject({ duration_seconds: 60, reps: null });
	});

	it('leaves the folder out of an update (Hevy refuses it there)', () => {
		expect(routineBody(pushDay, { forUpdate: true }).routine).not.toHaveProperty('folder_id');
	});
});

describe('in a line', () => {
	it('says the sets, the range and the weight, counting warm-ups apart', () => {
		expect(setsLine(pushDay.exercises[0])).toBe('2 × 6–8 · 70 kg (+1 warm-up)');
		expect(setsLine(pushDay.exercises[1])).toBe('2 × 1 min');
	});

	it('guesses about how long it takes, to the nearest five minutes', () => {
		expect(minutesFor(pushDay)).toBe(15);
	});
});

describe('the builder', () => {
	it('keeps to the gear there is', () => {
		const dumbbells = choosable(SAMPLE_EXERCISES, 'dumbbells');
		expect(dumbbells.every((exercise) => ['dumbbell', 'none'].includes(exercise.equipment))).toBe(
			true
		);
		expect(choosable(SAMPLE_EXERCISES, 'gym')).toHaveLength(SAMPLE_EXERCISES.length);
	});

	const answer: BuildAnswer = {
		title: 'Upper body',
		notes: 'Leave a rep in the tank.',
		exercises: [
			{
				templateId: BENCH,
				warmupSets: 1,
				sets: 3,
				repMin: 6,
				repMax: 8,
				seconds: 0,
				restSeconds: 150,
				notes: ''
			},
			{
				templateId: 'INVENTED',
				warmupSets: 0,
				sets: 3,
				repMin: 8,
				repMax: 8,
				seconds: 0,
				restSeconds: 60,
				notes: ''
			},
			{
				templateId: PULL_UP,
				warmupSets: 2,
				sets: 3,
				repMin: 8,
				repMax: 8,
				seconds: 0,
				restSeconds: 92,
				notes: 'Full hang'
			},
			{
				templateId: PLANK,
				warmupSets: 0,
				sets: 2,
				repMin: 0,
				repMax: 0,
				seconds: 45,
				restSeconds: 45,
				notes: ''
			},
			{
				templateId: BENCH,
				warmupSets: 0,
				sets: 9,
				repMin: 1,
				repMax: 1,
				seconds: 0,
				restSeconds: 60,
				notes: ''
			}
		]
	};

	it('turns the answer into a workout, without made-up or repeated exercises', () => {
		const workout = draftFromAnswer(answer, catalog, new Map([[BENCH, 80]]));
		expect(workout?.exercises.map((exercise) => exercise.title)).toEqual([
			'Bench Press (Barbell)',
			'Pull Up',
			'Plank'
		]);
		const [bench, pullUp, plank] = workout!.exercises;
		expect(bench.sets.map((set) => [set.type, set.weightKg])).toEqual([
			['warmup', 40],
			['normal', 80],
			['normal', 80],
			['normal', 80]
		]);
		expect(bench.sets[1]).toMatchObject({ repMin: 6, repMax: 8, reps: null });
		// A bodyweight exercise gets no warm-ups and no weight; rest rounds to 15 seconds.
		expect(pullUp.sets).toHaveLength(3);
		expect(pullUp.restSeconds).toBe(90);
		expect(pullUp.sets[0]).toMatchObject({ reps: 8, weightKg: null });
		expect(plank.sets[0]).toMatchObject({ seconds: 45, reps: null });
	});

	it('gives up on an answer with fewer than two real exercises', () => {
		expect(
			draftFromAnswer({ ...answer, exercises: answer.exercises.slice(0, 2) }, catalog)
		).toBeNull();
		expect(draftFromAnswer(null, catalog)).toBeNull();
	});

	const bench = catalog.get(BENCH)!;
	const curl = catalog.get(CURL)!;
	const set = (
		workoutId: string,
		at: string,
		weightKg: number | null,
		reps: number,
		type = 'normal'
	) => ({
		workoutId,
		at,
		type,
		weightKg,
		reps
	});

	it('starts from the last session’s heaviest working set', () => {
		const history = [
			set('a', '2026-12-01T08:00:00Z', 90, 5),
			set('b', '2026-12-08T08:00:00Z', 50, 10, 'warmup'),
			set('b', '2026-12-08T08:00:00Z', 75, 6),
			set('b', '2026-12-08T08:00:00Z', 72.5, 8)
		];
		expect(startingWeight(history, bench, 8)).toBe(75);
	});

	it('goes up a plate’s step after reaching the top of the range', () => {
		expect(startingWeight([set('b', '2026-12-08T08:00:00Z', 75, 8)], bench, 8)).toBe(77.5);
		expect(startingWeight([set('b', '2026-12-08T08:00:00Z', 14, 12)], curl, 12)).toBe(16);
	});

	it('has no weight without weighted history', () => {
		expect(startingWeight([], bench, 8)).toBeNull();
		expect(startingWeight([set('b', '2026-12-08T08:00:00Z', null, 10)], bench, 8)).toBeNull();
	});

	it('sums up the last two weeks by muscle, newest first', () => {
		const lines = recentTraining(
			[
				{
					id: '1',
					title: 'Push',
					routineId: null,
					start: '2026-12-14T07:00:00Z',
					exercises: [
						{ templateId: BENCH, title: '' },
						{ templateId: '878CD1D0', title: '' }
					]
				},
				{ id: '2', title: 'Legs', routineId: null, start: '2026-11-01T07:00:00Z', exercises: [] }
			],
			catalog,
			new Date('2026-12-15T07:00:00Z'),
			'Australia/Sydney'
		);
		expect(lines).toEqual(['Mon 14 Dec: Push (chest, shoulders)']);
	});
});

describe('talking to Hevy', () => {
	const answering = (routes: Record<string, unknown>, status = 200) =>
		vi.fn(async (url: string | URL | Request) => {
			const path = new URL(String(url)).pathname + new URL(String(url)).search;
			const body = Object.entries(routes).find(([route]) => path.startsWith(route))?.[1];
			return new Response(JSON.stringify(body ?? {}), {
				status: body === undefined ? 404 : status
			});
		}) as unknown as typeof fetch;

	it('checks a key looks like one before calling', () => {
		expect(cleanKey(' 1A2B3C4D-0000-4000-8000-123456789ABC ')).toBe(
			'1a2b3c4d-0000-4000-8000-123456789abc'
		);
		expect(cleanKey('my-key')).toBeNull();
	});

	it('sends the key in its own header and reads who it is', async () => {
		const fetchFn = answering({ '/v1/user/info': { data: { username: 'brenton', is_pro: true } } });
		expect(await hevy('key', fetchFn, 'https://hevy.test').user()).toEqual({
			name: 'brenton',
			pro: true
		});
		const init = vi.mocked(fetchFn).mock.calls[0][1] as RequestInit;
		expect((init.headers as Record<string, string>)['api-key']).toBe('key');
	});

	it('reads every page of exercises', async () => {
		const fetchFn = vi.fn(async (url: string | URL | Request) => {
			const page = Number(new URL(String(url)).searchParams.get('page'));
			return new Response(
				JSON.stringify({
					page,
					page_count: 2,
					exercise_templates: [
						{
							id: `T${page}`,
							title: `Exercise ${page}`,
							type: 'weight_reps',
							primary_muscle_group: 'chest',
							equipment: 'barbell'
						}
					]
				})
			);
		}) as unknown as typeof fetch;
		const list = await hevy('key', fetchFn, 'https://hevy.test').exercises();
		expect(list.map((exercise) => exercise.id)).toEqual(['T1', 'T2']);
	});

	it('takes a routine id whether Hevy wraps it in a list or not', async () => {
		for (const routine of [{ id: 'r1' }, [{ id: 'r1' }]]) {
			const fetchFn = answering({ '/v1/routines': { routine } }, 201);
			expect(await hevy('key', fetchFn, 'https://hevy.test').createRoutine(pushDay)).toBe('r1');
		}
	});

	it('names what went wrong', async () => {
		const failing = (status: number, body = '') =>
			vi.fn(async () => new Response(body, { status })) as unknown as typeof fetch;
		const problem = async (fetchFn: typeof fetch) =>
			hevy('key', fetchFn, 'https://hevy.test')
				.createRoutine(pushDay)
				.catch((error: HevyError) => error.problem);
		expect(await problem(failing(401))).toBe('signed-out');
		expect(await problem(failing(403, 'routine-limit-exceeded'))).toBe('limit');
		expect(await problem(failing(503))).toBe('unreachable');
		expect(await problem(failing(400, '{"error":"bad"}'))).toBe('refused');
	});

	it('keeps an exercise template small, and skips broken ones', () => {
		expect(
			catalogEntry({
				id: 'B',
				title: ' Bench Press (Barbell) ',
				type: 'weight_reps',
				primary_muscle_group: 'chest',
				secondary_muscle_groups: ['triceps'],
				equipment: 'barbell',
				is_custom: false,
				thumbnail_url: 'https://…'
			})
		).toEqual({
			id: 'B',
			title: 'Bench Press (Barbell)',
			kind: 'weight_reps',
			muscle: 'chest',
			others: ['triceps'],
			equipment: 'barbell',
			custom: false
		});
		expect(catalogEntry({ title: 'No id' })).toBeNull();
	});
});
