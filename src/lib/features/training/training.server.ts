import { error } from '@sveltejs/kit';
import { aiConfigured, askForJson } from '#lib/server/ai.js';
import { dbError } from '#lib/server/db.js';
import { myId } from '#lib/features/household/household.server.js';
import {
	BUILD_SCHEMA,
	catalogLines,
	choosable,
	draftFromAnswer,
	startingWeight,
	type BuildAnswer
} from '#lib/features/hevy/builder.js';
import {
	HevyError,
	myExercises,
	myHevy,
	myHevyClient,
	SAMPLE_EXERCISES,
	sampleHevy
} from '#lib/features/hevy/hevy.server.js';
import { minutesFor, type CatalogExercise, type Workout } from '#lib/features/hevy/workout.js';
import { addDays, todayISO } from '#lib/time.js';
import { historyOf, readLogged, type LoggedWorkout } from './logged.js';
import {
	draftPlan,
	PLAN_SCHEMA,
	planContent,
	planOptions,
	planPrompt,
	type PlanAnswer
} from './planner.js';
import {
	DAY_NAME,
	MUSCLE_GROUP,
	type TrainingToday,
	weekOf,
	type Block,
	type CheckIn,
	type Plan,
	type TrainingProfile
} from './program.js';
import { assess, lighter, type Review } from './progress.js';
import { templatePlan } from './template.js';
import { bodyFacts, readBody, type BodyEntry } from './body.js';
import { heartFacts, restingTrend } from './health.js';
import { myHealth } from './health.server.js';
import {
	clearSessions,
	renameSessions,
	scheduleSessions,
	tickFromHevy
} from './sessions.server.js';

/**
 * Training, server side: the profile, blocks (draft → active → done), the copy of logged workouts
 * (synced from Hevy's change feed), progression after each logged session, the lighter week, and
 * the weekly check-in. Everything is the signed-in person's own (RLS: owner only).
 */

type Fetch = typeof fetch;
const IMPORT_DAYS = 90;
const SYNC_EVERY_MS = 5 * 60_000;

// ---- Sample mode: one person's training, in memory. ----

const sampleLogged = (
	daysAgo: number,
	id: string,
	title: string,
	sets: [string, number, number][]
): LoggedWorkout => {
	const start = new Date(Date.now() - daysAgo * 86_400_000);
	start.setUTCHours(7, 0, 0, 0);
	const byExercise = new Map<string, [number, number][]>();
	for (const [templateId, weight, reps] of sets)
		byExercise.set(templateId, [...(byExercise.get(templateId) ?? []), [weight, reps]]);
	return {
		id,
		routineId: null,
		title,
		startedAt: start.toISOString(),
		endedAt: new Date(start.getTime() + 52 * 60_000).toISOString(),
		exercises: [...byExercise].map(([templateId, done]) => ({
			templateId,
			title: SAMPLE_EXERCISES.find((exercise) => exercise.id === templateId)?.title ?? '',
			sets: done.map(([weightKg, reps]) => ({
				type: 'normal',
				weightKg,
				reps,
				seconds: null,
				metres: null,
				rpe: 8
			}))
		}))
	};
};

export const sampleTraining: {
	profile: TrainingProfile | null;
	blocks: Block[];
	workouts: LoggedWorkout[];
} = {
	profile: null,
	blocks: [],
	workouts: [
		sampleLogged(2, 'sample-w3', 'Upper', [
			['79D0BB3A', 70, 8],
			['79D0BB3A', 70, 8],
			['79D0BB3A', 70, 7],
			['55E6546F', 60, 10],
			['55E6546F', 60, 10],
			['37FCC2BB', 14, 12]
		]),
		sampleLogged(4, 'sample-w2', 'Lower', [
			['D04AC939', 90, 6],
			['D04AC939', 90, 6],
			['C6272009', 80, 8],
			['C6272009', 80, 8]
		]),
		sampleLogged(7, 'sample-w1', 'Upper', [
			['79D0BB3A', 67.5, 8],
			['79D0BB3A', 67.5, 8],
			['55E6546F', 57.5, 10]
		])
	]
};

// ---- The profile. ----

export async function getProfile(locals: App.Locals): Promise<TrainingProfile | null> {
	if (!locals.supabase) return sampleTraining.profile;
	const { data, error: problem } = await locals.supabase
		.from('training_profiles')
		.select('*')
		.eq('profile_id', myId(locals))
		.maybeSingle();
	if (problem) {
		console.error('[training] profile', problem.code);
		return null;
	}
	if (!data) return null;
	return {
		goal: data.goal,
		weekdays: data.weekdays,
		minutes: data.minutes,
		kit: data.kit,
		experience: data.experience,
		avoid: data.avoid,
		// Before the body migration's pushed, these aren't there yet.
		heightCm: (data.height_cm as number | null | undefined) ?? null,
		useBody: (data.use_body as boolean | undefined) ?? true
	};
}

export async function saveProfile(locals: App.Locals, profile: TrainingProfile) {
	if (!locals.supabase) {
		sampleTraining.profile = profile;
		return;
	}
	const { heightCm, useBody, ...rest } = profile;
	const { error: problem } = await locals.supabase
		.from('training_profiles')
		.upsert({ profile_id: myId(locals), ...rest, height_cm: heightCm, use_body: useBody });
	if (problem) dbError(problem);
}

// ---- Blocks. ----

const toBlock = (row: Record<string, unknown>): Block => ({
	id: row.id as string,
	title: row.title as string,
	status: row.status as Block['status'],
	startsOn: (row.starts_on as string | null) ?? null,
	weeks: row.weeks as number,
	plan: row.plan as Plan,
	hevyFolderId: (row.hevy_folder_id as number | null) ?? null,
	deloadUntil: (row.deload_until as string | null) ?? null,
	note: (row.note as CheckIn | null) ?? null
});

const BLOCK_COLUMNS =
	'id, title, status, starts_on, weeks, plan, hevy_folder_id, deload_until, note';

/** The active block and the waiting draft, if any. */
export async function myBlocks(
	locals: App.Locals
): Promise<{ active: Block | null; draft: Block | null }> {
	if (!locals.supabase)
		return {
			active: sampleTraining.blocks.find((block) => block.status === 'active') ?? null,
			draft: sampleTraining.blocks.find((block) => block.status === 'draft') ?? null
		};
	const { data, error: problem } = await locals.supabase
		.from('training_blocks')
		.select(BLOCK_COLUMNS)
		.eq('profile_id', myId(locals))
		.in('status', ['active', 'draft'])
		.order('created_at', { ascending: false });
	if (problem) {
		console.error('[training] blocks', problem.code);
		return { active: null, draft: null };
	}
	const blocks = (data ?? []).map(toBlock);
	return {
		active: blocks.find((block) => block.status === 'active') ?? null,
		draft: blocks.find((block) => block.status === 'draft') ?? null
	};
}

async function updateBlock(
	locals: App.Locals,
	id: string,
	change: Partial<Record<string, unknown>>
) {
	if (!locals.supabase) {
		const block = sampleTraining.blocks.find((entry) => entry.id === id);
		if (!block) error(404, 'That block isn’t there any more.');
		const map: Record<string, keyof Block> = {
			status: 'status',
			starts_on: 'startsOn',
			plan: 'plan',
			hevy_folder_id: 'hevyFolderId',
			deload_until: 'deloadUntil',
			note: 'note',
			title: 'title',
			weeks: 'weeks'
		};
		for (const [key, value] of Object.entries(change))
			(block as unknown as Record<string, unknown>)[map[key]] = value;
		return;
	}
	const { error: problem } = await locals.supabase
		.from('training_blocks')
		.update(change)
		.eq('id', id);
	if (problem) dbError(problem);
}

/** A new draft (any older draft goes). */
async function saveDraft(locals: App.Locals, draft: { title: string; weeks: number; plan: Plan }) {
	if (!locals.supabase) {
		sampleTraining.blocks = sampleTraining.blocks.filter((block) => block.status !== 'draft');
		sampleTraining.blocks.push({
			id: crypto.randomUUID(),
			status: 'draft',
			startsOn: null,
			hevyFolderId: null,
			deloadUntil: null,
			note: null,
			...draft
		});
		return;
	}
	const me = myId(locals);
	await locals.supabase.from('training_blocks').delete().eq('profile_id', me).eq('status', 'draft');
	const { error: problem } = await locals.supabase
		.from('training_blocks')
		.insert({ profile_id: me, title: draft.title, weeks: draft.weeks, plan: draft.plan });
	if (problem) dbError(problem);
}

/**
 * A session changed in the editor: in the plan waiting for review, or in the running block,
 * where its Hevy routine follows straight away.
 */
export async function saveSession(
	locals: App.Locals,
	which: 'draft' | 'active',
	key: string,
	workout: Workout,
	fetchFn: Fetch = fetch
) {
	const block = (await myBlocks(locals))[which];
	if (!block) error(404, 'That plan isn’t there any more.');
	const plan = structuredClone(block.plan);
	const session = plan.sessions.find((entry) => entry.key === key);
	if (!session) error(404, 'That session isn’t in the plan.');
	session.workout = workout;
	session.title = workout.title.slice(0, 40);
	await updateBlock(locals, block.id, { plan });
	if (which === 'active') {
		await pushSessions(locals, plan, [key], fetchFn);
		await renameSessions(locals, { ...block, plan }, session);
	}
}

export async function discardDraft(locals: App.Locals) {
	if (!locals.supabase) {
		sampleTraining.blocks = sampleTraining.blocks.filter((block) => block.status !== 'draft');
		return;
	}
	const { error: problem } = await locals.supabase
		.from('training_blocks')
		.delete()
		.eq('profile_id', myId(locals))
		.eq('status', 'draft');
	if (problem) dbError(problem);
}

/** Starting weights for a plan's lifts, from the person's own logged sets. */
function weightsFrom(
	workouts: LoggedWorkout[],
	answer: { templateId: string; repMin: number; repMax: number }[],
	catalog: ReadonlyMap<string, CatalogExercise>
) {
	const weights = new Map<string, number | null>();
	for (const exercise of answer) {
		const known = catalog.get(exercise.templateId);
		if (!known || weights.has(known.id)) continue;
		const history = historyOf(workouts, known.id).flatMap(({ workoutId, at, sets }) =>
			sets.map((set) => ({ workoutId, at, type: set.type, weightKg: set.weightKg, reps: set.reps }))
		);
		weights.set(
			known.id,
			startingWeight(history, known, exercise.repMin !== exercise.repMax ? exercise.repMax : null)
		);
	}
	return weights;
}

/** The muscles trained in the last two weeks, for the planner's context. */
function recentMuscles(workouts: LoggedWorkout[], catalog: ReadonlyMap<string, CatalogExercise>) {
	const since = Date.now() - 14 * 86_400_000;
	const muscles = new Set<string>();
	for (const workout of workouts)
		if (Date.parse(workout.startedAt) >= since)
			for (const exercise of workout.exercises) {
				const group = MUSCLE_GROUP[catalog.get(exercise.templateId)?.muscle ?? ''];
				if (group) muscles.add(group.toLowerCase());
			}
	return [...muscles];
}

/**
 * Plans a block for the person's profile: Claude when it can, else the standard split (so there's
 * always a plan). Saved as the draft for them to look over before it goes to Hevy.
 */
export async function planBlock(
	locals: App.Locals,
	{ useAi = true, change = '' }: { useAi?: boolean; change?: string } = {}
) {
	const profile = await getProfile(locals);
	if (!profile) error(400, 'Set up your training first.');
	const catalog = await myExercises(locals);
	if (!catalog.length) error(400, 'Connect Hevy first.');
	await syncWorkouts(locals).catch(() => undefined);
	const workouts = await myWorkouts(locals, 60);
	const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));

	let draft: { title: string; weeks: number; plan: Plan } | null = null;
	let byAi = false;
	if (useAi && aiConfigured) {
		const body = profile.useBody
			? [
					...bodyFacts(await myBody(locals).catch(() => []), profile.heightCm, todayISO()),
					// From the Apple Watch, if it sends (Preferences › Apple Health): summaries only.
					...heartFacts(
						await myHealth(locals, new Date(Date.now() - 35 * 86_400_000).toISOString()),
						workouts
					)
				]
			: [];
		// Planning again: what they asked to change, and what the last plan was, to change from.
		const { draft: previous } = await myBlocks(locals);
		const before = previous
			? previous.plan.sessions
					.map(
						(session) =>
							`${session.title}: ${session.workout.exercises.map((exercise) => exercise.title).join(', ')}`
					)
					.join('\n')
			: '';
		const answer = await askForJson<PlanAnswer>({
			system: planPrompt(profile, recentMuscles(workouts, byId), body, { change, before }),
			content: planContent(planOptions(catalog, profile)),
			schema: PLAN_SCHEMA as unknown as Record<string, unknown>,
			model: 'sharp',
			maxTokens: 6000,
			timeoutMs: 90_000
		});
		if (answer) {
			const weights = weightsFrom(
				workouts,
				answer.sessions.flatMap((session) => session.exercises),
				byId
			);
			draft = draftPlan(answer, profile, byId, weights);
			byAi = Boolean(draft);
		}
	}
	if (draft) draft.plan.byAi = true;
	draft ??= templatePlan(profile, catalog);
	if (!draft) error(400, 'Couldn’t find enough of your Hevy exercises for a plan.');
	if (!byAi) {
		// The standard split's weights come from history too.
		const lifts = draft.plan.sessions.flatMap((session) =>
			session.workout.exercises.map((exercise) => {
				const first = exercise.sets.find((set) => set.type !== 'warmup');
				return {
					templateId: exercise.templateId,
					repMin: first?.repMin ?? first?.reps ?? 0,
					repMax: first?.repMax ?? first?.reps ?? 0
				};
			})
		);
		const weights = weightsFrom(workouts, lifts, byId);
		for (const session of draft.plan.sessions)
			for (const exercise of session.workout.exercises) {
				const weight = weights.get(exercise.templateId);
				if (weight == null) continue;
				for (const set of exercise.sets)
					set.weightKg =
						set.type === 'warmup' ? Math.round((weight * 0.5) / 2.5) * 2.5 || null : weight;
			}
	}
	await saveDraft(locals, draft);
	return { byAi };
}

/** Sends the draft to Hevy (a folder, a routine a session) and makes it the active block. */
export async function startBlock(locals: App.Locals, fetchFn: Fetch = fetch) {
	const { active, draft } = await myBlocks(locals);
	if (!draft) error(404, 'There’s no plan waiting.');
	const plan = structuredClone(draft.plan);
	let folderId: number | null = null;
	if (locals.supabase) {
		const client = await myHevyClient(locals, fetchFn);
		if (!client) throw new HevyError('signed-out');
		folderId = await client.createFolder(draft.title);
		for (const session of plan.sessions)
			session.routineId = await client.createRoutine(session.workout, folderId);
	} else {
		for (const session of plan.sessions) {
			session.routineId = `sample-routine-${session.key}-${draft.id.slice(0, 4)}`;
			sampleHevy.routines.set(session.routineId, session.workout);
		}
	}
	if (active) {
		await updateBlock(locals, active.id, { status: 'done' });
		await clearSessions(locals, active);
	}
	const startsOn = todayISO();
	await updateBlock(locals, draft.id, {
		status: 'active',
		starts_on: startsOn,
		plan,
		hevy_folder_id: folderId
	});
	// This week's sessions onto the task list, so Today shows what's on.
	await scheduleSessions(locals, { ...draft, status: 'active', startsOn, plan });
}

export async function endBlock(locals: App.Locals) {
	const { active } = await myBlocks(locals);
	if (!active) return;
	await updateBlock(locals, active.id, { status: 'done' });
	await clearSessions(locals, active);
}

// ---- Logged workouts. ----

/** The latest logged workouts, newest first; with `before`, only ones that started before it. */
export async function myWorkouts(
	locals: App.Locals,
	limit = 30,
	before?: string
): Promise<LoggedWorkout[]> {
	if (!locals.supabase)
		return [...sampleTraining.workouts]
			.filter((workout) => !before || workout.startedAt < before)
			.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
			.slice(0, limit);
	let query = locals.supabase
		.from('hevy_workouts')
		.select('id, routine_id, title, started_at, ended_at, exercises')
		.eq('profile_id', myId(locals));
	if (before) query = query.lt('started_at', before);
	const { data, error: problem } = await query
		.order('started_at', { ascending: false })
		.limit(limit);
	if (problem) {
		console.error('[training] workouts', problem.code);
		return [];
	}
	return (data ?? []).map((row) => ({
		id: row.id as string,
		routineId: (row.routine_id as string | null) ?? null,
		title: row.title as string,
		startedAt: row.started_at as string,
		endedAt: (row.ended_at as string | null) ?? null,
		exercises: row.exercises as LoggedWorkout['exercises']
	}));
}

export async function getLogged(
	locals: App.Locals,
	id: string
): Promise<{ workout: LoggedWorkout; review: Review | null }> {
	if (!locals.supabase) {
		const workout = sampleTraining.workouts.find((entry) => entry.id === id);
		if (!workout) error(404, 'That workout isn’t here.');
		return { workout, review: sampleReviews.get(id) ?? null };
	}
	const { data, error: problem } = await locals.supabase
		.from('hevy_workouts')
		.select('id, routine_id, title, started_at, ended_at, exercises, review')
		.eq('profile_id', myId(locals))
		.eq('id', id)
		.maybeSingle();
	if (problem) dbError(problem);
	if (!data) error(404, 'That workout isn’t here.');
	return {
		workout: {
			id: data.id as string,
			routineId: (data.routine_id as string | null) ?? null,
			title: data.title as string,
			startedAt: data.started_at as string,
			endedAt: (data.ended_at as string | null) ?? null,
			exercises: data.exercises as LoggedWorkout['exercises']
		},
		review: (data.review as Review | null) ?? null
	};
}

const sampleReviews = new Map<string, Review>();

/** For the journeys: log a workout in sample mode as if done in Hevy. */
export function logSampleWorkout(workout: LoggedWorkout) {
	sampleTraining.workouts.push(workout);
}

/**
 * Brings in what changed in Hevy: the last 90 days the first time, then the change feed from
 * where it left off. A logged session from the active block is then assessed (once), its
 * routine's targets moved on in Hevy. Every five minutes at most, unless `force`.
 */
export async function syncWorkouts(
	locals: App.Locals,
	{ force = false, fetchFn = fetch }: { force?: boolean; fetchFn?: Fetch } = {}
): Promise<{ added: number; ticked: number }> {
	if (!locals.supabase) {
		const assessed = await assessNew(locals, sampleTraining.workouts, fetchFn);
		const ticked = await tickFromHevy(locals, sampleTraining.workouts);
		await topUp(locals);
		return { ...assessed, ticked };
	}
	const link = await myHevy(locals);
	if (!link) return { added: 0, ticked: 0 };
	const me = myId(locals);
	const { data: state } = await locals.supabase
		.from('hevy_links')
		.select('synced_at')
		.eq('profile_id', me)
		.maybeSingle();
	const syncedAt = (state?.synced_at as string | null) ?? null;
	if (!force && syncedAt && Date.now() - Date.parse(syncedAt) < SYNC_EVERY_MS)
		return { added: 0, ticked: 0 };
	const client = await myHevyClient(locals, fetchFn);
	if (!client) return { added: 0, ticked: 0 };

	const startedSync = new Date().toISOString();
	const changed: LoggedWorkout[] = [];
	const deleted: string[] = [];
	if (!syncedAt) {
		const since = Date.now() - IMPORT_DAYS * 86_400_000;
		for (let page = 1; page <= 15; page++) {
			const { pages, workouts } = await client.workoutsPage(page);
			const read = workouts
				.map(readLogged)
				.filter((workout): workout is LoggedWorkout => Boolean(workout));
			changed.push(...read.filter((workout) => Date.parse(workout.startedAt) >= since));
			if (page >= pages || read.some((workout) => Date.parse(workout.startedAt) < since)) break;
		}
	} else {
		for (let page = 1; page <= 10; page++) {
			const { pages, events } = await client.eventsPage(syncedAt, page);
			for (const raw of events) {
				const event = raw as { type?: string; id?: string; workout?: unknown };
				if (event.type === 'deleted' && typeof event.id === 'string') deleted.push(event.id);
				else {
					const workout = readLogged(event.workout);
					if (workout) changed.push(workout);
				}
			}
			if (page >= pages) break;
		}
	}

	if (changed.length) {
		const { error: problem } = await locals.supabase.from('hevy_workouts').upsert(
			changed.map((workout) => ({
				id: workout.id,
				profile_id: me,
				routine_id: workout.routineId,
				title: workout.title,
				started_at: workout.startedAt,
				ended_at: workout.endedAt,
				exercises: workout.exercises
			})),
			{ onConflict: 'profile_id,id' }
		);
		if (problem) dbError(problem);
	}
	if (deleted.length) {
		const { error: problem } = await locals.supabase
			.from('hevy_workouts')
			.delete()
			.eq('profile_id', me)
			.in('id', deleted);
		if (problem) dbError(problem);
	}
	await assessNew(locals, changed, fetchFn);
	// Logged in Hevy: its task on the list ticks itself off.
	const ticked = await tickFromHevy(locals, changed).catch((problem) => {
		console.error('[training] tick', problem instanceof Error ? problem.message : problem);
		return 0;
	});
	// Only now is this sync done: if anything above fails, the next one starts from the same place
	// and brings these workouts in again, rather than passing over them for good.
	const { error: doneProblem } = await locals.supabase
		.from('hevy_links')
		.update({ synced_at: startedSync })
		.eq('profile_id', me);
	if (doneProblem) dbError(doneProblem);
	await topUp(locals);
	return { added: changed.length, ticked };
}

/** The coming week's sessions on the task list (a new week's appear as the old one goes). */
async function topUp(locals: App.Locals) {
	const { active } = await myBlocks(locals);
	if (active)
		await scheduleSessions(locals, active).catch((problem) =>
			console.error('[training] schedule', problem instanceof Error ? problem.message : problem)
		);
}

/** How many assessed workouts a plan remembers: well over what one sync can bring in twice. */
const ASSESSED_KEPT = 60;

/** Assesses newly logged sessions of the active block (oldest first), once each. */
async function assessNew(locals: App.Locals, workouts: LoggedWorkout[], fetchFn: Fetch) {
	const { active } = await myBlocks(locals);
	await restoreAfterDeload(locals, active, fetchFn);
	if (!active?.startsOn) return { added: workouts.length };
	const routines = new Map(active.plan.sessions.map((session) => [session.routineId, session.key]));
	const fresh = workouts
		.filter((workout) => workout.routineId && routines.has(workout.routineId))
		.filter((workout) => todayISO(new Date(workout.startedAt)) >= active.startsOn!)
		.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
	if (!fresh.length) return { added: workouts.length };

	const reviewed = await reviewedIds(
		locals,
		fresh.map((workout) => workout.id)
	);
	const catalog = new Map((await myExercises(locals)).map((exercise) => [exercise.id, exercise]));
	const plan = structuredClone(active.plan);
	const touched = new Set<string>();
	const counted = new Set(plan.assessed);
	const reviews: { id: string; review: Review }[] = [];
	for (const workout of fresh) {
		if (reviewed.has(workout.id) || counted.has(workout.id)) continue;
		const session = plan.sessions.find((entry) => entry.routineId === workout.routineId)!;
		const deloading =
			active.deloadUntil !== null && todayISO(new Date(workout.startedAt)) <= active.deloadUntil;
		const result = assess(session.workout, workout, plan.progress, catalog);
		// In a lighter week, bests still count but the targets don't move.
		if (!deloading) session.workout = result.next;
		plan.progress = result.progress;
		touched.add(session.key);
		counted.add(workout.id);
		reviews.push({ id: workout.id, review: result.review });
	}
	if (!touched.size) return { added: workouts.length };
	// The targets and which workouts are in them first, in one write; then each workout's review.
	plan.assessed = [...counted].slice(-ASSESSED_KEPT);
	await updateBlock(locals, active.id, { plan });
	for (const { id, review } of reviews) await saveReview(locals, id, review);
	if (active.deloadUntil && active.deloadUntil >= todayISO()) return { added: workouts.length };
	await pushSessions(locals, plan, [...touched], fetchFn);
	return { added: workouts.length };
}

async function reviewedIds(locals: App.Locals, ids: string[]) {
	if (!locals.supabase) return new Set(ids.filter((id) => sampleReviews.has(id)));
	const { data } = await locals.supabase
		.from('hevy_workouts')
		.select('id')
		.eq('profile_id', myId(locals))
		.in('id', ids)
		.not('review', 'is', null);
	return new Set((data ?? []).map((row) => row.id as string));
}

async function saveReview(locals: App.Locals, id: string, review: Review) {
	if (!locals.supabase) {
		sampleReviews.set(id, review);
		return;
	}
	const { error: problem } = await locals.supabase
		.from('hevy_workouts')
		.update({ review })
		.eq('profile_id', myId(locals))
		.eq('id', id);
	// The targets are already saved: a missing review only means no summary on that workout.
	if (problem) console.error('[training] review', problem.code);
}

/** Puts sessions' current targets (or their lighter-week version) into their Hevy routines. */
async function pushSessions(
	locals: App.Locals,
	plan: Plan,
	keys: string[],
	fetchFn: Fetch,
	{ lighterWeek = false }: { lighterWeek?: boolean } = {}
) {
	const catalog = new Map((await myExercises(locals)).map((exercise) => [exercise.id, exercise]));
	const client = locals.supabase ? await myHevyClient(locals, fetchFn) : null;
	for (const session of plan.sessions) {
		if (!keys.includes(session.key) || !session.routineId) continue;
		const workout = lighterWeek ? lighter(session.workout, catalog) : session.workout;
		if (!locals.supabase) {
			sampleHevy.routines.set(session.routineId, workout);
			continue;
		}
		try {
			await client?.updateRoutine(session.routineId, workout);
		} catch (problem) {
			console.error(
				'[training] routine update',
				problem instanceof Error ? problem.message : problem
			);
		}
	}
}

// ---- The lighter week and check-ins. ----

export async function startLighterWeek(locals: App.Locals, fetchFn: Fetch = fetch) {
	const { active } = await myBlocks(locals);
	if (!active) error(404, 'There’s no block running.');
	const until = addDays(todayISO(), 6);
	await pushSessions(
		locals,
		active.plan,
		active.plan.sessions.map((session) => session.key),
		fetchFn,
		{ lighterWeek: true }
	);
	await updateBlock(locals, active.id, {
		deload_until: until,
		note: active.note ? { ...active.note, suggest: null } : null
	});
}

/** After a lighter week: the routines go back to their targets. */
async function restoreAfterDeload(locals: App.Locals, active: Block | null, fetchFn: Fetch) {
	if (!active?.deloadUntil || active.deloadUntil >= todayISO()) return;
	await pushSessions(
		locals,
		active.plan,
		active.plan.sessions.map((session) => session.key),
		fetchFn
	);
	await updateBlock(locals, active.id, { deload_until: null });
}

/**
 * The weekly check-in: worked out from the week's reviews (sessions done, lifts up, stalls), then
 * put in a line by Claude (or plainly, without it). Suggests a lighter week when lifts stall, and
 * the next block when this one's run its weeks. Once a week at most.
 */
export async function checkIn(locals: App.Locals, { force = false } = {}): Promise<CheckIn | null> {
	const { active } = await myBlocks(locals);
	if (!active?.startsOn) return null;
	if (!force && active.note && Date.now() - Date.parse(active.note.at) < 6 * 86_400_000)
		return active.note;
	const today = todayISO();
	const week = weekOf(active, today);
	if (week < 2 && !force) return active.note;

	const since = addDays(today, -7);
	const done = (await myWorkouts(locals, 20)).filter(
		(workout) =>
			todayISO(new Date(workout.startedAt)) >= since &&
			active.plan.sessions.some((session) => session.routineId === workout.routineId)
	).length;
	const stalled = Object.values(active.plan.progress).filter((lift) => lift.stalls >= 2).length;
	// Resting heart rate well up on the month before (from the Apple Watch): a sign to ease off.
	const resting = restingTrend(
		await myHealth(locals, new Date(Date.now() - 35 * 86_400_000).toISOString()).catch(() => [])
	);
	const runDown = Boolean(resting?.change && resting.change >= 5);
	const suggest: CheckIn['suggest'] =
		week > active.weeks
			? 'next-block'
			: (stalled >= 2 || runDown) && !active.deloadUntil
				? 'deload'
				: null;
	const facts = `Week ${week} of ${active.weeks}. ${done} of ${active.plan.sessions.length} sessions done in the last 7 days. ${stalled} lifts stalled two sessions or more.${
		runDown ? ` Resting heart rate is up ${resting!.change} bpm on the month before.` : ''
	}${
		suggest === 'deload'
			? ' Suggest a lighter week.'
			: suggest === 'next-block'
				? ' The block is finished: suggest planning the next one.'
				: ''
	}`;
	const plain =
		suggest === 'next-block'
			? 'That’s the block done. Time to plan the next one.'
			: suggest === 'deload'
				? stalled >= 2
					? `${stalled} lifts have hit a wall. A lighter week will sort them out.`
					: `Resting heart rate’s up ${resting!.change}. A lighter week might be just the thing.`
				: done >= active.plan.sessions.length
					? 'Every session done this week. Keep it rolling.'
					: done === 0
						? 'Quiet week so far. One session gets you going again.'
						: `${done} of ${active.plan.sessions.length} sessions this week. Solid.`;
	const answer = aiConfigured
		? await askForJson<{ line: string }>({
				system:
					'You are a mate who’s good at the gym, from Sydney: warm, a bit cheeky, never preachy, never hype. Write ONE short sentence (under 16 words) for a phone screen, from the facts given. A missed session is no big deal; never guilt them. Never comment on their body, weight or shape, and never mention diet. No emoji, no exclamation marks, no jargon. Australian English.',
				content: facts,
				schema: {
					type: 'object',
					additionalProperties: false,
					required: ['line'],
					properties: { line: { type: 'string' } }
				},
				maxTokens: 120,
				timeoutMs: 15_000
			}).catch(() => null)
		: null;
	const note: CheckIn = {
		text: (answer?.line?.trim() || plain).slice(0, 160),
		at: new Date().toISOString(),
		suggest,
		byAi: Boolean(answer?.line?.trim())
	};
	await updateBlock(locals, active.id, { note });
	return note;
}

// ---- Today. ----

/** What the Training tile on Today shows: today's session, or the next one, or set up. */
export async function trainingToday(
	locals: App.Locals,
	fetchFn: Fetch = fetch
): Promise<TrainingToday> {
	const [link, profile] = await Promise.all([myHevy(locals), getProfile(locals)]);
	if (!link || !profile)
		return { set: false, session: null, next: null, doneToday: false, lighter: false };
	const { ticked } = await syncWorkouts(locals, { fetchFn }).catch((problem) => {
		console.error('[training] sync', problem instanceof Error ? problem.message : problem);
		return { ticked: 0 };
	});
	const { active } = await myBlocks(locals);
	if (!active)
		return { set: false, session: null, next: null, doneToday: false, lighter: false, ticked };
	const today = todayISO();
	const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
	const session = active.plan.sessions.find((entry) => entry.weekday === weekday) ?? null;
	const recent = await myWorkouts(locals, 12);
	const doneToday = recent.some((workout) => todayISO(new Date(workout.startedAt)) === today);
	// This week, Monday on: block sessions logged, of how many planned.
	const monday = addDays(today, -((weekday + 6) % 7));
	const routines = new Set(active.plan.sessions.map((entry) => entry.routineId));
	const doneThisWeek = recent.filter(
		(workout) => todayISO(new Date(workout.startedAt)) >= monday && routines.has(workout.routineId)
	).length;
	let next: TrainingToday['next'] = null;
	for (let ahead = 1; ahead <= 7 && !next; ahead++) {
		const day = (weekday + ahead) % 7;
		const found = active.plan.sessions.find((entry) => entry.weekday === day);
		if (found)
			next = {
				title: found.title,
				day: ahead === 1 ? 'tomorrow' : DAY_NAME[day],
				inDays: ahead
			};
	}
	return {
		set: true,
		session: session && {
			key: session.key,
			title: session.title,
			minutes: minutesFor(session.workout),
			exercises: session.workout.exercises.length
		},
		next,
		doneToday,
		lighter: Boolean(active.deloadUntil && active.deloadUntil >= today),
		week: { done: doneThisWeek, of: active.plan.sessions.length },
		ticked
	};
}

/**
 * Today's session, changed for today only (short on time, something sore): Claude reshapes it from
 * the person's exercises, keeping the planned weights for lifts it keeps. Without the AI, a short
 * session keeps the first lifts that fit. The plan itself doesn't change.
 */
export async function adjustSession(
	locals: App.Locals,
	key: string,
	ask: { minutes: number | null; sore: string }
): Promise<Workout | null> {
	const { active } = await myBlocks(locals);
	const session = active?.plan.sessions.find((entry) => entry.key === key);
	if (!active || !session) error(404, 'That session isn’t in the plan.');
	const catalog = await myExercises(locals);
	const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
	const planned = new Map(
		session.workout.exercises.map((exercise) => [
			exercise.templateId,
			exercise.sets.find((set) => set.type !== 'warmup')?.weightKg ?? null
		])
	);
	const profile = await getProfile(locals);
	const title = `${session.title} · ${ask.minutes ? `${ask.minutes} min` : 'adjusted'}`;

	if (aiConfigured) {
		const answer = await askForJson<BuildAnswer>({
			system: `You adjust one planned gym session for today only. Australian English.
- ${ask.minutes ? `It must fit about ${ask.minutes} minutes, counting rest: keep the most important lifts (the first ones), cut or shorten the rest, and trim rest times a little if needed.` : 'Keep the length about the same.'}
${ask.sore ? `- They said: "${ask.sore}". Swap out anything that loads it for a similar exercise from the list that doesn't, or drop it.\n` : ''}- Use only exercise ids from the list. Keep exercises from the planned session where you can.
- Same answer shape as the plan: sets (working), warmupSets, repMin, repMax, seconds, restSeconds, notes.
- title: "${title}". notes: one short line on what changed.`,
			content: `Planned session:\n${session.workout.exercises
				.map(
					(exercise) =>
						`${exercise.templateId} | ${exercise.title} | ${exercise.sets.filter((set) => set.type !== 'warmup').length} sets`
				)
				.join('\n')}\n\nTheir exercises (id | name | muscles | equipment):\n${catalogLines(
				choosable(catalog, profile?.kit ?? 'gym')
			)}`,
			schema: BUILD_SCHEMA as unknown as Record<string, unknown>,
			maxTokens: 2000,
			timeoutMs: 30_000
		});
		const draft = draftFromAnswer(answer, byId, planned);
		if (draft) return { ...draft, title };
	}
	if (!ask.minutes) return null;
	// Without the AI: the first lifts that fit.
	const kept: Workout = { ...session.workout, title, exercises: [] };
	for (const exercise of session.workout.exercises) {
		const trial = { ...kept, exercises: [...kept.exercises, exercise] };
		if (kept.exercises.length && minutesFor(trial) > ask.minutes) break;
		kept.exercises.push(exercise);
	}
	return kept;
}

// ---- Body measurements (kept in Hevy). ----

const sampleBody: BodyEntry[] = [
	{ date: addDays(todayISO(), -35), values: { weight_kg: 84.1, waist: 89 } },
	{ date: addDays(todayISO(), -14), values: { weight_kg: 83.2, fat_percent: 19.5, waist: 88 } },
	{ date: addDays(todayISO(), -2), values: { weight_kg: 82.6, waist: 87.5 } }
];

/** The person's body measurements from Hevy, newest first (the last 30 entries at most). */
export async function myBody(locals: App.Locals, fetchFn: Fetch = fetch): Promise<BodyEntry[]> {
	if (!locals.supabase) return sampleBody;
	const client = await myHevyClient(locals, fetchFn);
	if (!client) return [];
	const entries: BodyEntry[] = [];
	for (let page = 1; page <= 3; page++) {
		const { pages, entries: raw } = await client.bodyPage(page);
		entries.push(...raw.map(readBody).filter((entry): entry is BodyEntry => Boolean(entry)));
		if (page >= pages) break;
	}
	return entries;
}

/** Today's measurements, into Hevy (merged with anything already logged today). */
export async function logBody(
	locals: App.Locals,
	values: BodyEntry['values'],
	fetchFn: Fetch = fetch
) {
	const date = todayISO();
	if (!locals.supabase) {
		const today = sampleBody.find((entry) => entry.date === date);
		if (today) Object.assign(today.values, values);
		else sampleBody.push({ date, values: { ...values } });
		return;
	}
	const client = await myHevyClient(locals, fetchFn);
	if (!client) throw new HevyError('signed-out');
	await client.saveBody(date, values);
}
