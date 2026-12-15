import { NOTES_KEY } from '$app/env/private';
import { dbError } from '#lib/server/db.js';
import { seal, sealingKey, unseal } from '#lib/server/sealed.js';
import { myId } from '#lib/features/household/household.server.js';
import {
	EXERCISE_KINDS,
	routineBody,
	type CatalogExercise,
	type ExerciseKind,
	type Workout
} from './workout.js';

/**
 * Each person's own Hevy: their API key (from Hevy › Settings › Developer, Hevy Pro), sealed and
 * readable only by them, and the calls home base makes with it. Hevy's API is api.hevyapp.com,
 * with the key in an `api-key` header. Only the server calls it: the key never reaches a phone.
 *
 * Calls fail with HevyError: 'signed-out' (the key was revoked or is wrong), 'limit' (a free
 * account's 4 routines), 'unreachable' (Hevy down or slow), 'gone' (the routine was deleted in
 * Hevy) or 'refused' (Hevy didn't like what was sent).
 */

export const HEVY_URL = 'https://api.hevyapp.com';
const WAIT_MS = 10_000;
/** The exercise list is read again after a week, or when someone taps Refresh. */
const CATALOG_KEEP_MS = 7 * 24 * 60 * 60 * 1000;

export type HevyProblem = 'signed-out' | 'limit' | 'unreachable' | 'gone' | 'refused';

export class HevyError extends Error {
	constructor(
		public problem: HevyProblem,
		detail = ''
	) {
		super(`Hevy: ${problem}${detail ? ` (${detail})` : ''}`);
	}
}

/** Said to the person when a call fails, by problem. */
export const HEVY_PROBLEMS: Record<HevyProblem, string> = {
	'signed-out': 'Hevy didn’t accept the key. Make a new one in Hevy and connect again.',
	limit: 'Hevy’s free plan holds 4 routines. Delete one in Hevy, or connect a Pro account.',
	unreachable: 'Couldn’t reach Hevy just now. Try again in a minute.',
	gone: 'That routine isn’t in Hevy any more.',
	refused: 'Hevy didn’t take that workout. Check the exercises and try again.'
};

export const hevyReady = () => Boolean(sealingKey(NOTES_KEY));
const keyContext = (profileId: string) => `hevy:${profileId}`;

type Fetch = typeof fetch;

/** A key as Hevy issues it: a UUID. Anything else is a copying slip, caught before calling. */
export function cleanKey(typed: string): string | null {
	const key = typed.trim().toLowerCase();
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key) ? key : null;
}

/** Hevy's API with one person's key. `base` is for tests (a stand-in server). */
export function hevy(key: string, fetchFn: Fetch = fetch, base = HEVY_URL) {
	async function call(path: string, init: { method?: string; body?: unknown } = {}) {
		let response: Response;
		try {
			response = await fetchFn(`${base}${path}`, {
				method: init.method ?? 'GET',
				headers: {
					'api-key': key,
					accept: 'application/json',
					...(init.body ? { 'content-type': 'application/json' } : {})
				},
				body: init.body ? JSON.stringify(init.body) : undefined,
				signal: AbortSignal.timeout(WAIT_MS)
			});
		} catch (problem) {
			throw new HevyError('unreachable', problem instanceof Error ? problem.message : '');
		}
		if (response.status === 401) throw new HevyError('signed-out');
		if (response.status === 403) {
			const said = await response.text().catch(() => '');
			throw new HevyError(/limit/i.test(said) ? 'limit' : 'signed-out');
		}
		if (response.status === 404) throw new HevyError('gone');
		if (response.status === 429 || response.status >= 500)
			throw new HevyError('unreachable', String(response.status));
		if (!response.ok) {
			const said = await response.text().catch(() => '');
			throw new HevyError('refused', `${response.status} ${said.slice(0, 200)}`);
		}
		const body = await response.text().catch(() => '');
		try {
			return body ? (JSON.parse(body) as unknown) : {};
		} catch {
			// A half-sent or garbled answer: treat it as Hevy being unreachable, not a crash.
			throw new HevyError('unreachable', 'unreadable answer');
		}
	}

	return {
		/** Who the key belongs to: their username (and whether they're Pro). */
		async user() {
			const body = (await call('/v1/user/info')) as { data?: Record<string, unknown> };
			const data = body.data ?? (body as Record<string, unknown>);
			return {
				name: String(data.username ?? data.name ?? '').slice(0, 100),
				pro: data.is_pro !== false
			};
		},

		/** Every exercise the person has in Hevy, theirs and Hevy's own, a hundred at a time. */
		async exercises(): Promise<CatalogExercise[]> {
			const all: CatalogExercise[] = [];
			for (let page = 1, pages = 1; page <= pages && page <= 20; page++) {
				const body = (await call(`/v1/exercise_templates?page=${page}&pageSize=100`)) as {
					page_count?: number;
					exercise_templates?: unknown[];
				};
				pages = Number(body.page_count) || 1;
				for (const raw of body.exercise_templates ?? []) {
					const exercise = catalogEntry(raw);
					if (exercise) all.push(exercise);
				}
			}
			return all;
		},

		/** The person's most recent workouts, newest first (Hevy gives ten a page). */
		async recentWorkouts(pages = 2): Promise<HevyWorkout[]> {
			const all: HevyWorkout[] = [];
			for (let page = 1; page <= pages; page++) {
				const body = (await call(`/v1/workouts?page=${page}&pageSize=10`)) as {
					page_count?: number;
					workouts?: unknown[];
				};
				for (const raw of body.workouts ?? []) {
					const workout = readWorkout(raw);
					if (workout) all.push(workout);
				}
				if (page >= (Number(body.page_count) || 1)) break;
			}
			return all;
		},

		/** Every logged set of one exercise, oldest first, as Hevy keeps them. */
		async history(templateId: string): Promise<HistorySet[]> {
			const body = (await call(`/v1/exercise_history/${encodeURIComponent(templateId)}`)) as {
				exercise_history?: unknown[];
			};
			return (body.exercise_history ?? []).flatMap((raw) => {
				const entry = raw as Record<string, unknown>;
				const start = String(entry.workout_start_time ?? '');
				if (!start) return [];
				return [
					{
						workoutId: String(entry.workout_id ?? ''),
						at: start,
						type: String(entry.set_type ?? 'normal'),
						weightKg: typeof entry.weight_kg === 'number' ? entry.weight_kg : null,
						reps: typeof entry.reps === 'number' ? entry.reps : null
					}
				];
			});
		},

		/** A page of logged workouts, newest first, as Hevy sends them (ten a page at most). */
		async workoutsPage(page: number) {
			const body = (await call(`/v1/workouts?page=${page}&pageSize=10`)) as {
				page_count?: number;
				workouts?: unknown[];
			};
			return { pages: Number(body.page_count) || 1, workouts: body.workouts ?? [] };
		},

		/** What's changed since a moment: workouts updated (whole) or deleted (by id). */
		async eventsPage(since: string, page: number) {
			const body = (await call(
				`/v1/workouts/events?since=${encodeURIComponent(since)}&page=${page}&pageSize=10`
			)) as { page_count?: number; events?: unknown[] };
			return { pages: Number(body.page_count) || 1, events: body.events ?? [] };
		},

		/** Body measurements, newest first (Hevy keeps one a day), as Hevy sends them. */
		async bodyPage(page: number) {
			const body = (await call(`/v1/body_measurements?page=${page}&pageSize=10`)) as {
				page_count?: number;
				body_measurements?: unknown[];
			};
			return { pages: Number(body.page_count) || 1, entries: body.body_measurements ?? [] };
		},

		/**
		 * A day's measurements: a new entry, or (Hevy keeps one a day) that day's entry replaced
		 * with these values merged over what it had.
		 */
		async saveBody(date: string, values: Record<string, number | null>) {
			try {
				await call('/v1/body_measurements', { method: 'POST', body: { date, ...values } });
			} catch (problem) {
				if (!(
					problem instanceof HevyError &&
					problem.problem === 'refused' &&
					/\(409\b/.test(problem.message)
				))
					throw problem;
				// That day's entry is there already: merge into it (PUT replaces every field).
				const raw = (await call(`/v1/body_measurements/${date}`)) as Record<string, unknown>;
				const existing = (raw.body_measurement ?? raw.data ?? raw) as Record<string, unknown>;
				const merged: Record<string, unknown> = {};
				for (const [key, value] of Object.entries(existing))
					if (key !== 'date' && key !== 'picture_url' && typeof value === 'number')
						merged[key] = value;
				await call(`/v1/body_measurements/${date}`, {
					method: 'PUT',
					body: {
						...merged,
						...Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null))
					}
				});
			}
		},

		/** A routine folder (a block lives in one); its id. Hevy puts new folders first. */
		async createFolder(title: string): Promise<number> {
			const body = (await call('/v1/routine_folders', {
				method: 'POST',
				body: { routine_folder: { title } }
			})) as { routine_folder?: { id?: number } | { id?: number }[] };
			const folder = Array.isArray(body.routine_folder)
				? body.routine_folder[0]
				: body.routine_folder;
			if (typeof folder?.id !== 'number') throw new HevyError('refused', 'no folder id');
			return folder.id;
		},

		/** A new routine in "My Routines" (or a folder); its id, to update it later. */
		async createRoutine(workout: Workout, folderId: number | null = null): Promise<string> {
			const body = (await call('/v1/routines', {
				method: 'POST',
				body: routineBody(workout, { folderId })
			})) as {
				routine?: { id?: string } | { id?: string }[];
			};
			const routine = Array.isArray(body.routine) ? body.routine[0] : body.routine;
			if (!routine?.id) throw new HevyError('refused', 'no routine id');
			return String(routine.id);
		},

		async updateRoutine(routineId: string, workout: Workout): Promise<void> {
			await call(`/v1/routines/${encodeURIComponent(routineId)}`, {
				method: 'PUT',
				body: routineBody(workout, { forUpdate: true })
			});
		}
	};
}

export interface HevyWorkout {
	id: string;
	title: string;
	routineId: string | null;
	start: string;
	exercises: { templateId: string; title: string }[];
}

export interface HistorySet {
	workoutId: string;
	at: string;
	type: string;
	weightKg: number | null;
	reps: number | null;
}

/** An exercise template as Hevy sends it, kept small for the list home base holds. */
export function catalogEntry(raw: unknown): CatalogExercise | null {
	if (!raw || typeof raw !== 'object') return null;
	const entry = raw as Record<string, unknown>;
	const id = typeof entry.id === 'string' ? entry.id : '';
	const title = typeof entry.title === 'string' ? entry.title.trim() : '';
	if (!id || !title) return null;
	const kind = EXERCISE_KINDS.includes(entry.type as ExerciseKind)
		? (entry.type as ExerciseKind)
		: 'weight_reps';
	return {
		id: id.slice(0, 64),
		title: title.slice(0, 100),
		kind,
		muscle: String(entry.primary_muscle_group ?? 'other').slice(0, 30),
		others: (Array.isArray(entry.secondary_muscle_groups) ? entry.secondary_muscle_groups : [])
			.map((muscle) => String(muscle).slice(0, 30))
			.slice(0, 6),
		equipment: String(entry.equipment ?? 'other').slice(0, 30),
		custom: entry.is_custom === true
	};
}

function readWorkout(raw: unknown): HevyWorkout | null {
	if (!raw || typeof raw !== 'object') return null;
	const entry = raw as Record<string, unknown>;
	if (typeof entry.id !== 'string' || typeof entry.start_time !== 'string') return null;
	return {
		id: entry.id,
		title: String(entry.title ?? '').slice(0, 100),
		routineId: typeof entry.routine_id === 'string' ? entry.routine_id : null,
		start: entry.start_time,
		exercises: (Array.isArray(entry.exercises) ? entry.exercises : []).flatMap((raw) => {
			const exercise = raw as Record<string, unknown>;
			return typeof exercise.exercise_template_id === 'string'
				? [{ templateId: exercise.exercise_template_id, title: String(exercise.title ?? '') }]
				: [];
		})
	};
}

// ---- The person's connection, kept in hevy_links. ----

export interface HevyLink {
	name: string;
	exercises: CatalogExercise[];
	exercisesAt: string | null;
}

/** Sample mode: a pretend connection, so the journeys can build and send a workout. */
export const sampleHevy: { link: HevyLink | null; routines: Map<string, Workout> } = {
	link: null,
	routines: new Map()
};

/** The signed-in person's Hevy connection (never the key), or null when they haven't one. */
export async function myHevy(locals: App.Locals): Promise<HevyLink | null> {
	if (!locals.supabase) return sampleHevy.link;
	const { data, error: problem } = await locals.supabase
		.from('hevy_links')
		.select('hevy_name, exercises, exercises_at')
		.eq('profile_id', myId(locals))
		.maybeSingle();
	if (problem) {
		// Before the migration is pushed: as if not connected.
		console.error('[hevy] reading the connection', problem.code);
		return null;
	}
	if (!data) return null;
	return {
		name: data.hevy_name as string,
		exercises: (data.exercises as CatalogExercise[]) ?? [],
		exercisesAt: data.exercises_at as string | null
	};
}

/** The signed-in person's Hevy client, or null when they haven't connected (or the key won't open). */
export async function myHevyClient(locals: App.Locals, fetchFn: Fetch = fetch) {
	if (!locals.supabase || !hevyReady()) return null;
	const me = myId(locals);
	const { data } = await locals.supabase
		.from('hevy_links')
		.select('sealed_key')
		.eq('profile_id', me)
		.maybeSingle();
	if (!data) return null;
	const key = await unseal(data.sealed_key as string, sealingKey(NOTES_KEY)!, keyContext(me));
	return key ? hevy(key, fetchFn) : null;
}

/** Checks the key with Hevy, then keeps it (sealed) with the person's exercise list. */
export async function connectHevy(
	locals: App.Locals,
	typed: string,
	fetchFn: Fetch = fetch
): Promise<{ message: string | null }> {
	const key = cleanKey(typed);
	if (!key) return { message: 'Hevy keys look like 1a2b3c4d-… with 36 letters and numbers.' };
	if (!locals.supabase) {
		sampleHevy.link = {
			name: 'sample',
			exercises: SAMPLE_EXERCISES,
			exercisesAt: new Date().toISOString()
		};
		return { message: null };
	}
	if (!hevyReady()) return { message: 'Hevy isn’t set up yet.' };
	const client = hevy(key, fetchFn);
	let name: string;
	let exercises: CatalogExercise[];
	try {
		({ name } = await client.user());
		exercises = await client.exercises();
	} catch (problem) {
		if (problem instanceof HevyError)
			return {
				message:
					problem.problem === 'signed-out'
						? 'Hevy didn’t accept that key. Check it’s the whole key, from a Hevy Pro account.'
						: HEVY_PROBLEMS[problem.problem]
			};
		throw problem;
	}
	const me = myId(locals);
	const { error: problem } = await locals.supabase.from('hevy_links').upsert({
		profile_id: me,
		sealed_key: await seal(key, sealingKey(NOTES_KEY)!, keyContext(me)),
		hevy_name: name,
		exercises,
		exercises_at: new Date().toISOString()
	});
	if (problem) dbError(problem);
	return { message: null };
}

export async function disconnectHevy(locals: App.Locals) {
	if (!locals.supabase) {
		sampleHevy.link = null;
		return;
	}
	const { error: problem } = await locals.supabase
		.from('hevy_links')
		.delete()
		.eq('profile_id', myId(locals));
	if (problem) dbError(problem);
}

/**
 * The person's exercise list, read from Hevy again when it's a week old or `force` (Refresh):
 * a custom exercise added in Hevy shows up. Falls back to the kept copy if Hevy can't be reached.
 */
export async function myExercises(
	locals: App.Locals,
	{ force = false, fetchFn = fetch }: { force?: boolean; fetchFn?: Fetch } = {}
): Promise<CatalogExercise[]> {
	const link = await myHevy(locals);
	if (!link) return [];
	const fresh =
		link.exercisesAt &&
		Date.now() - Date.parse(link.exercisesAt) < CATALOG_KEEP_MS &&
		link.exercises.length;
	if (fresh && !force) return link.exercises;
	if (!locals.supabase) return link.exercises;
	const client = await myHevyClient(locals, fetchFn);
	if (!client) return link.exercises;
	try {
		const exercises = await client.exercises();
		if (!exercises.length) return link.exercises;
		await locals.supabase
			.from('hevy_links')
			.update({ exercises, exercises_at: new Date().toISOString() })
			.eq('profile_id', myId(locals));
		return exercises;
	} catch (problem) {
		if (force) throw problem;
		console.error('[hevy] exercise list', problem instanceof Error ? problem.message : problem);
		return link.exercises;
	}
}

/** Sends a workout to the person's Hevy: a new routine, or the one it became last time. */
export async function sendToHevy(
	locals: App.Locals,
	workout: Workout,
	routineId: string | null,
	fetchFn: Fetch = fetch
): Promise<string> {
	if (!locals.supabase) {
		const id = routineId ?? `sample-routine-${sampleHevy.routines.size + 1}`;
		sampleHevy.routines.set(id, workout);
		return id;
	}
	const client = await myHevyClient(locals, fetchFn);
	if (!client) throw new HevyError('signed-out');
	if (routineId) {
		try {
			await client.updateRoutine(routineId, workout);
			return routineId;
		} catch (problem) {
			// Deleted in Hevy since: make it again.
			if (!(problem instanceof HevyError && problem.problem === 'gone')) throw problem;
		}
	}
	return client.createRoutine(workout);
}

// ---- A small exercise list for sample mode (the shape Hevy's has). ----

const ex = (
	id: string,
	title: string,
	muscle: string,
	equipment: string,
	kind: ExerciseKind = 'weight_reps',
	others: string[] = []
): CatalogExercise => ({ id, title, kind, muscle, others, equipment, custom: false });

export const SAMPLE_EXERCISES: CatalogExercise[] = [
	ex('79D0BB3A', 'Bench Press (Barbell)', 'chest', 'barbell', 'weight_reps', [
		'triceps',
		'shoulders'
	]),
	ex('3601968B', 'Bench Press (Dumbbell)', 'chest', 'dumbbell', 'weight_reps', ['triceps']),
	ex('07B38369', 'Incline Bench Press (Dumbbell)', 'chest', 'dumbbell', 'weight_reps', [
		'shoulders'
	]),
	ex('878CD1D0', 'Overhead Press (Barbell)', 'shoulders', 'barbell', 'weight_reps', ['triceps']),
	ex('422B08F1', 'Lateral Raise (Dumbbell)', 'shoulders', 'dumbbell'),
	ex('BE640BA0', 'Triceps Pushdown', 'triceps', 'machine'),
	ex('D04AC939', 'Squat (Barbell)', 'quadriceps', 'barbell', 'weight_reps', ['glutes']),
	ex('C6272009', 'Romanian Deadlift (Barbell)', 'hamstrings', 'barbell', 'weight_reps', ['glutes']),
	ex('B8127AD1', 'Leg Press (Machine)', 'quadriceps', 'machine', 'weight_reps', ['glutes']),
	ex('B537D09F', 'Lunge (Dumbbell)', 'quadriceps', 'dumbbell', 'weight_reps', ['glutes']),
	ex('A69FF221', 'Seated Leg Curl (Machine)', 'hamstrings', 'machine'),
	ex('06745E58', 'Calf Raise (Machine)', 'calves', 'machine'),
	ex('1B2B1E7C', 'Pull Up', 'lats', 'none', 'bodyweight_reps', ['biceps']),
	ex('F1E57334', 'Lat Pulldown (Cable)', 'lats', 'machine', 'weight_reps', ['biceps']),
	ex('55E6546F', 'Bent Over Row (Barbell)', 'upper_back', 'barbell', 'weight_reps', ['lats']),
	ex('37FCC2BB', 'Bicep Curl (Dumbbell)', 'biceps', 'dumbbell'),
	ex('8CC9A0A0', 'Push Up', 'chest', 'none', 'reps_only', ['triceps']),
	ex('C6C9B8A0', 'Plank', 'abdominals', 'none', 'duration'),
	ex('6A6C31A5', 'Hanging Leg Raise', 'abdominals', 'none', 'reps_only'),
	ex('243710DE', 'Rowing Machine', 'cardio', 'machine', 'distance_duration')
];
