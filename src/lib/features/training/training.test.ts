import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ NOTES_KEY: '' }));
vi.mock('#lib/features/household/household.server.js', () => ({ myId: () => 'me' }));
const ai = vi.hoisted(() => ({ answer: null as unknown }));
vi.mock('#lib/server/ai.js', () => ({
	aiConfigured: true,
	askForJson: async () => ai.answer
}));

const { SAMPLE_EXERCISES, sampleHevy } = await import('#lib/features/hevy/hevy.server.js');
const { cleanSet } = await import('#lib/features/hevy/workout.js');
const { bestSet, oneRepMax, readLogged, volume } = await import('./logged.js');
const { assess, lighter, reviewLine, targetLine } = await import('./progress.js');
const { cleanProfile, weeklySets, splitFor } = await import('./program.js');
const { draftPlan } = await import('./planner.js');
const { templatePlan } = await import('./template.js');
const training = await import('./training.server.js');

import type { Workout } from '#lib/features/hevy/workout.js';
import type { LoggedWorkout } from './logged.js';
import type { TrainingProfile } from './program.js';

const catalog = new Map(SAMPLE_EXERCISES.map((exercise) => [exercise.id, exercise]));
const BENCH = '79D0BB3A';
const CURL = '37FCC2BB';
const PULL_UP = '1B2B1E7C';
const PLANK = 'C6C9B8A0';

const planned: Workout = {
	title: 'Upper A',
	notes: '',
	exercises: [
		{
			templateId: BENCH,
			title: 'Bench Press (Barbell)',
			kind: 'weight_reps',
			restSeconds: 150,
			notes: '',
			sets: [
				cleanSet({ type: 'warmup', weightKg: 35, reps: 10 }, 'weight_reps'),
				cleanSet({ weightKg: 70, repMin: 6, repMax: 8 }, 'weight_reps'),
				cleanSet({ weightKg: 70, repMin: 6, repMax: 8 }, 'weight_reps')
			]
		},
		{
			templateId: CURL,
			title: 'Bicep Curl (Dumbbell)',
			kind: 'weight_reps',
			restSeconds: 60,
			notes: '',
			sets: [cleanSet({ weightKg: 14, repMin: 10, repMax: 12 }, 'weight_reps')]
		},
		{
			templateId: PULL_UP,
			title: 'Pull Up',
			kind: 'bodyweight_reps',
			restSeconds: 90,
			notes: '',
			sets: [cleanSet({ reps: 8 }, 'bodyweight_reps'), cleanSet({ reps: 8 }, 'bodyweight_reps')]
		},
		{
			templateId: PLANK,
			title: 'Plank',
			kind: 'duration',
			restSeconds: 45,
			notes: '',
			sets: [cleanSet({ seconds: 45 }, 'duration')]
		}
	]
};

const set = (
	weightKg: number | null,
	reps: number | null,
	type = 'normal',
	seconds: number | null = null
) => ({
	type,
	weightKg,
	reps,
	seconds,
	metres: null,
	rpe: null
});

const logged = (
	exercises: [string, ReturnType<typeof set>[]][],
	routineId: string | null = null
): LoggedWorkout => ({
	id: crypto.randomUUID(),
	routineId,
	title: 'Upper A',
	startedAt: new Date().toISOString(),
	endedAt: null,
	exercises: exercises.map(([templateId, sets]) => ({ templateId, title: '', sets }))
});

describe('reading a logged workout', () => {
	it('takes Hevy’s shape and keeps what matters', () => {
		const workout = readLogged({
			id: 'w1',
			title: 'Push',
			routine_id: 'r1',
			start_time: '2026-12-14T07:00:00Z',
			end_time: '2026-12-14T07:55:00Z',
			exercises: [
				{
					exercise_template_id: BENCH,
					title: 'Bench Press (Barbell)',
					sets: [{ type: 'normal', weight_kg: 70, reps: 8, rpe: 8.5, duration_seconds: null }]
				},
				{ title: 'no template id' }
			]
		});
		expect(workout).toMatchObject({ id: 'w1', routineId: 'r1', title: 'Push' });
		expect(workout?.exercises).toHaveLength(1);
		expect(workout?.exercises[0].sets[0]).toEqual({
			type: 'normal',
			weightKg: 70,
			reps: 8,
			seconds: null,
			metres: null,
			rpe: 8.5
		});
		expect(readLogged({ title: 'no id' })).toBeNull();
	});

	it('works out the best set, one-rep max and volume (warm-ups don’t count)', () => {
		expect(oneRepMax({ weightKg: 100, reps: 1 })).toBe(100);
		expect(oneRepMax({ weightKg: 60, reps: 15 })).toBeNull();
		expect(bestSet([set(40, 10, 'warmup'), set(70, 8), set(75, 5)])).toEqual({
			max: 88.7,
			weightKg: 70,
			reps: 8,
			label: '70 kg × 8'
		});
		expect(volume(logged([[BENCH, [set(40, 10, 'warmup'), set(70, 8), set(70, 7)]]]))).toBe(1050);
	});
});

describe('progressive overload', () => {
	it('adds a plate’s step when every working set reaches the top of the range', () => {
		const { next, review } = assess(
			planned,
			logged([[BENCH, [set(35, 10, 'warmup'), set(70, 8), set(70, 8)]]]),
			{},
			catalog
		);
		expect(targetLine(next.exercises[0])).toBe('72.5 kg × 6–8');
		// Warm-up follows at about half.
		expect(next.exercises[0].sets[0].weightKg).toBe(37.5);
		expect(review.lifts[0]).toMatchObject({
			outcome: 'up',
			next: '72.5 kg × 6–8',
			best: '70 kg × 8'
		});
	});

	it('holds when a set falls short, and steps dumbbells by 2 kg', () => {
		const { next, review } = assess(
			planned,
			logged([
				[BENCH, [set(70, 8), set(70, 6)]],
				[CURL, [set(14, 12)]]
			]),
			{},
			catalog
		);
		expect(review.lifts[0].outcome).toBe('hold');
		expect(targetLine(next.exercises[0])).toBe('70 kg × 6–8');
		expect(targetLine(next.exercises[1])).toBe('16 kg × 10–12');
	});

	it('eases back 10% after three sessions without beating the best', () => {
		let progress = {};
		let workout = planned;
		const outcomes: string[] = [];
		for (let session = 0; session < 4; session++) {
			const result = assess(
				workout,
				logged([[BENCH, [set(70, 6), set(70, 6)]]]),
				progress,
				catalog
			);
			progress = result.progress;
			workout = result.next;
			outcomes.push(result.review.lifts[0].outcome);
		}
		// The first session sets a best; three without beating it, then ease.
		expect(outcomes).toEqual(['hold', 'hold', 'hold', 'ease']);
		expect(targetLine(workout.exercises[0])).toBe('62.5 kg × 6–8');
	});

	it('adds a rep to bodyweight work and five seconds to holds', () => {
		const { next } = assess(
			planned,
			logged([
				[PULL_UP, [set(null, 8), set(null, 9)]],
				[PLANK, [set(null, null, 'normal', 50)]]
			]),
			{},
			catalog
		);
		expect(targetLine(next.exercises[2])).toBe('9 reps');
		expect(targetLine(next.exercises[3])).toBe('50 s');
	});

	it('leaves a skipped lift alone and sums it up in a line', () => {
		const { review } = assess(planned, logged([[BENCH, [set(70, 8), set(70, 8)]]]), {}, catalog);
		expect(review.lifts.filter((lift) => lift.outcome === 'skipped')).toHaveLength(3);
		expect(reviewLine(review)).toBe('1 up · 1 new best');
	});

	it('makes a lighter week: half the sets, 10% off, one warm-up', () => {
		const easy = lighter(planned, catalog);
		expect(easy.exercises[0].sets.map((entry) => [entry.type, entry.weightKg])).toEqual([
			['warmup', 32.5],
			['normal', 62.5]
		]);
		expect(easy.title).toBe('Upper A (lighter week)');
	});
});

const profile: TrainingProfile = {
	goal: 'muscle',
	weekdays: [1, 3, 5],
	minutes: 60,
	kit: 'gym',
	experience: 'returning',
	avoid: '',
	heightCm: null,
	useBody: true
};

describe('the profile', () => {
	it('reads the setup form, and refuses an incomplete one', () => {
		const form = new FormData();
		for (const [key, value] of Object.entries({
			goal: 'strength',
			kit: 'gym',
			experience: 'regular',
			minutes: '60'
		}))
			form.set(key, value);
		form.append('weekdays', '5');
		form.append('weekdays', '1');
		form.append('weekdays', '9');
		expect(cleanProfile(form)).toMatchObject({ goal: 'strength', weekdays: [1, 5], minutes: 60 });
		form.set('minutes', '61');
		expect(cleanProfile(form)).toBeNull();
	});

	it('picks a split for the days', () => {
		expect(splitFor(3)).toMatch(/full body/);
		expect(splitFor(4)).toMatch(/upper/);
		expect(splitFor(6)).toMatch(/push/);
	});
});

describe('planning', () => {
	const exercise = (templateId: string, rpe = 8) => ({
		templateId,
		warmupSets: 0,
		sets: 3,
		repMin: 8,
		repMax: 12,
		seconds: 0,
		restSeconds: 90,
		rpe,
		notes: ''
	});

	it('puts sessions on the person’s days, once each, Monday first, RPE in the note', () => {
		const plan = draftPlan(
			{
				title: 'Full body',
				why: 'Because.',
				summary: 'Legs first.',
				weeks: 12,
				sessions: [
					{
						weekday: 5,
						title: 'C',
						focus: 'Legs',
						exercises: [exercise('D04AC939'), exercise('B8127AD1')]
					},
					{
						weekday: 2,
						title: 'A',
						focus: 'Upper',
						exercises: [exercise(BENCH, 7), exercise('55E6546F')]
					},
					{
						weekday: 5,
						title: 'B',
						focus: 'Back',
						exercises: [exercise('F1E57334'), exercise(CURL)]
					}
				]
			},
			profile,
			catalog
		);
		// Tuesday isn't one of theirs and Friday's taken twice: they land on Monday and Wednesday.
		expect(plan?.plan.sessions.map((session) => [session.weekday, session.title])).toEqual([
			[1, 'A'],
			[3, 'B'],
			[5, 'C']
		]);
		expect(plan?.weeks).toBe(8);
		expect(plan?.plan.sessions[0].workout.exercises[0].notes).toBe('RPE 7');
	});

	it('makes a standard plan without the AI, from the person’s own exercises', () => {
		const plan = templatePlan(profile, SAMPLE_EXERCISES)!;
		expect(plan.plan.sessions.map((session) => session.title)).toEqual([
			'Full body A',
			'Full body B',
			'Full body C'
		]);
		expect(plan.plan.sessions[0].workout.exercises[0].title).toBe('Squat (Barbell)');
		const sets = Object.fromEntries(weeklySets(plan.plan, catalog));
		expect(sets.Legs).toBeGreaterThan(6);
		expect(sets.Back).toBeGreaterThan(3);
		const four = templatePlan({ ...profile, weekdays: [1, 2, 4, 5] }, SAMPLE_EXERCISES)!;
		expect(four.plan.sessions.map((session) => session.title)).toEqual([
			'Upper A',
			'Lower A',
			'Upper B',
			'Lower B'
		]);
	});
});

describe('a block, end to end (sample mode)', () => {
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
		training.sampleTraining.profile = profile;
		training.sampleTraining.blocks = [];
		ai.answer = null;
	});

	it('plans (standard, without an answer), starts in Hevy, and moves targets when a session is logged', async () => {
		expect(await training.planBlock(locals)).toEqual({ byAi: false });
		let { draft, active } = await training.myBlocks(locals);
		expect(draft?.plan.sessions).toHaveLength(3);
		expect(active).toBeNull();

		await training.startBlock(locals);
		({ draft, active } = await training.myBlocks(locals));
		expect(draft).toBeNull();
		const session = active!.plan.sessions[0];
		expect(session.routineId).toBeTruthy();
		expect(sampleHevy.routines.get(session.routineId!)).toEqual(session.workout);

		// Every working set of the first lift at the top of its range: it goes up, in Hevy too.
		const first = session.workout.exercises[0];
		const weight = first.sets.find((entry) => entry.type !== 'warmup')!.weightKg;
		const top = first.sets.find((entry) => entry.type !== 'warmup')!.repMax!;
		const done = logged(
			[
				[
					first.templateId,
					first.sets.filter((entry) => entry.type !== 'warmup').map(() => set(weight, top))
				]
			],
			session.routineId
		);
		training.logSampleWorkout(done);
		await training.syncWorkouts(locals);
		({ active } = await training.myBlocks(locals));
		const moved = active!.plan.sessions[0].workout.exercises[0].sets.find(
			(entry) => entry.type !== 'warmup'
		)!;
		expect(moved.weightKg).toBe((weight ?? 0) + 2.5);
		expect(
			sampleHevy.routines
				.get(session.routineId!)
				?.exercises[0].sets.find((entry) => entry.type !== 'warmup')?.weightKg
		).toBe((weight ?? 0) + 2.5);
		const { review } = await training.getLogged(locals, done.id);
		expect(review?.up).toBe(1);

		// Syncing again doesn't assess the same session twice.
		await training.syncWorkouts(locals);
		({ active } = await training.myBlocks(locals));
		expect(
			active!.plan.sessions[0].workout.exercises[0].sets.find((entry) => entry.type !== 'warmup')!
				.weightKg
		).toBe((weight ?? 0) + 2.5);
	});

	it('takes the AI’s plan when it answers, with weights from history', async () => {
		ai.answer = {
			title: 'Upper / lower',
			why: 'Twice a week each.',
			summary: 'Chest and back carry it.',
			weeks: 4,
			sessions: [1, 3, 5].map((weekday) => ({
				weekday,
				title: `Day ${weekday}`,
				focus: 'Everything',
				exercises: [
					{
						templateId: BENCH,
						warmupSets: 1,
						sets: 3,
						repMin: 6,
						repMax: 8,
						seconds: 0,
						restSeconds: 150,
						rpe: 8,
						notes: ''
					},
					{
						templateId: '55E6546F',
						warmupSets: 0,
						sets: 3,
						repMin: 8,
						repMax: 10,
						seconds: 0,
						restSeconds: 90,
						rpe: 8,
						notes: ''
					}
				]
			}))
		};
		expect(await training.planBlock(locals)).toEqual({ byAi: true });
		const { draft } = await training.myBlocks(locals);
		const bench = draft!.plan.sessions[0].workout.exercises[0];
		// The sample history's last bench: its top set, 70 × 8, reached the top of 6–8: a step up.
		expect(bench.sets.find((entry) => entry.type !== 'warmup')?.weightKg).toBe(72.5);
	});
});

describe('body measurements', async () => {
	const { bodyFacts, bodyFromForm, latest, readBody } = await import('./body.js');
	const { muscleLoad } = await import('./program.js');
	const { planPrompt } = await import('./planner.js');

	it('keeps only real numbers from Hevy, and checks the form', () => {
		expect(readBody({ date: '2026-12-01', weight_kg: 82, fat_percent: null, neck_cm: 40 })).toEqual(
			{
				date: '2026-12-01',
				values: { weight_kg: 82 }
			}
		);
		expect(readBody({ date: 'yesterday', weight_kg: 82 })).toBeNull();
		const form = new FormData();
		form.set('weight_kg', '82,45');
		form.set('waist', '');
		expect(bodyFromForm(form)).toEqual({ weight_kg: 82.5 });
		form.set('waist', '900');
		expect(bodyFromForm(form)).toBeNull();
		expect(bodyFromForm(new FormData())).toBeNull();
	});

	it('gives the latest of each, how it moved, and plain facts for Claude', () => {
		const entries = [
			{ date: '2026-10-20', values: { weight_kg: 84 } },
			{ date: '2026-12-10', values: { weight_kg: 82.6, waist: 86 } }
		];
		const now = latest(entries, '2026-12-15');
		expect(now.weight_kg).toEqual({ value: 82.6, date: '2026-12-10', change: -1.4 });
		expect(now.waist?.change).toBeNull();
		expect(bodyFacts(entries, 180, '2026-12-15')).toEqual([
			'Height 180 cm',
			'Weight 82.6 kg (down 1.4 kg in about 6 weeks)',
			'Waist 86 cm'
		]);
	});

	it('tells Claude the facts, and never to comment on them', () => {
		const prompt = planPrompt(profile, [], ['Weight 82.6 kg'], { change: 'More arms', before: '' });
		expect(prompt).toContain('Weight 82.6 kg');
		expect(prompt).toMatch(/Never comment on their body/);
		expect(prompt).toContain('More arms');
		expect(planPrompt(profile, [])).not.toMatch(/Weight/);
	});

	it('counts the sets each muscle gets, other muscles half', () => {
		const load = muscleLoad([{ workout: planned }], catalog);
		const bench = catalog.get(BENCH)!;
		expect(load[bench.muscle]).toBeGreaterThan(0);
		for (const other of bench.others) expect(load[other]).toBeLessThan(load[bench.muscle]);
	});
});
