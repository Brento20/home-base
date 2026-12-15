/**
 * A workout as home base keeps it on a task (tasks.workout), and how it becomes a Hevy routine.
 *
 * Exercises are Hevy's own (their template ids, from the person's Hevy exercise list), so a
 * routine made from one opens in Hevy with every exercise, its sets, reps, weights and rest.
 * Weights are kilograms, as Hevy's API takes them; Hevy shows them in the person's own unit.
 */

/** How Hevy logs an exercise: weight and reps, reps alone, time, distance and time… */
export const EXERCISE_KINDS = [
	'weight_reps',
	'reps_only',
	'bodyweight_reps',
	'bodyweight_assisted_reps',
	'duration',
	'weight_duration',
	'distance_duration',
	'short_distance_weight'
] as const;
export type ExerciseKind = (typeof EXERCISE_KINDS)[number];

export const SET_TYPES = ['warmup', 'normal', 'failure', 'dropset'] as const;
export type SetType = (typeof SET_TYPES)[number];

/** One of the person's Hevy exercises, as kept in hevy_links.exercises. */
export interface CatalogExercise {
	id: string;
	title: string;
	kind: ExerciseKind;
	muscle: string;
	others: string[];
	equipment: string;
	custom: boolean;
}

export interface WorkoutSet {
	type: SetType;
	weightKg: number | null;
	/** A target like 8, or a range like 8–12 (repMin and repMax). */
	reps: number | null;
	repMin: number | null;
	repMax: number | null;
	seconds: number | null;
	metres: number | null;
}

export interface WorkoutExercise {
	templateId: string;
	title: string;
	kind: ExerciseKind;
	restSeconds: number;
	notes: string;
	sets: WorkoutSet[];
}

export interface Workout {
	title: string;
	notes: string;
	exercises: WorkoutExercise[];
}

export const WORKOUT_TITLE_MAX = 80;
export const WORKOUT_NOTES_MAX = 500;
export const EXERCISE_NOTES_MAX = 200;
export const EXERCISES_MAX = 12;
export const SETS_MAX = 8;
const WEIGHT_MAX_KG = 500;
const REPS_MAX = 100;
const SECONDS_MAX = 3 * 60 * 60;
const METRES_MAX = 100_000;
const REST_MAX = 600;

/** Which numbers a set of this kind has. */
export function measures(kind: ExerciseKind) {
	return {
		weight: [
			'weight_reps',
			'weight_duration',
			'short_distance_weight',
			'bodyweight_assisted_reps'
		].includes(kind),
		reps: ['weight_reps', 'reps_only', 'bodyweight_reps', 'bodyweight_assisted_reps'].includes(
			kind
		),
		seconds: ['duration', 'weight_duration', 'distance_duration'].includes(kind),
		metres: ['distance_duration', 'short_distance_weight'].includes(kind)
	};
}

const whole = (value: unknown, max: number, min = 0) => {
	const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
	if (typeof number !== 'number' || !Number.isFinite(number)) return null;
	const rounded = Math.round(number);
	return rounded < min || rounded > max ? null : rounded;
};

/** Kilograms to the nearest quarter: Hevy's plates and dumbbells don't go finer. */
const kilos = (value: unknown) => {
	const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
	if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) return null;
	if (number > WEIGHT_MAX_KG) return null;
	return Math.round(number * 4) / 4;
};

const text = (value: unknown, max: number) =>
	typeof value === 'string' ? value.trim().slice(0, max) : '';

/**
 * A set, with only the numbers its exercise's kind has. A rep range reads as one: 8–12 keeps
 * both ends (and no single target); the same number twice is just that number.
 */
export function cleanSet(raw: unknown, kind: ExerciseKind): WorkoutSet {
	const set = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const has = measures(kind);
	const type = SET_TYPES.includes(set.type as SetType) ? (set.type as SetType) : 'normal';
	let repMin = has.reps ? whole(set.repMin, REPS_MAX, 1) : null;
	let repMax = has.reps ? whole(set.repMax, REPS_MAX, 1) : null;
	let reps = has.reps ? whole(set.reps, REPS_MAX, 1) : null;
	if (repMin !== null && repMax !== null && repMin > repMax) [repMin, repMax] = [repMax, repMin];
	if (repMin !== null && repMax !== null && repMin !== repMax) reps = null;
	else {
		reps ??= repMin ?? repMax;
		repMin = repMax = null;
	}
	return {
		type,
		weightKg: has.weight ? kilos(set.weightKg) : null,
		reps,
		repMin,
		repMax,
		seconds: has.seconds ? whole(set.seconds, SECONDS_MAX, 1) : null,
		metres: has.metres ? whole(set.metres, METRES_MAX, 1) : null
	};
}

/**
 * A workout from a form or the database, checked against the person's exercise list: an
 * exercise Hevy doesn't have is dropped (its name and kind always come from the list, never
 * from what was sent). Null when there's no title or no exercise left.
 */
export function cleanWorkout(
	raw: unknown,
	catalog: ReadonlyMap<string, CatalogExercise>
): Workout | null {
	if (!raw || typeof raw !== 'object') return null;
	const input = raw as Record<string, unknown>;
	const title = text(input.title, WORKOUT_TITLE_MAX);
	const exercises: WorkoutExercise[] = [];
	for (const entry of Array.isArray(input.exercises) ? input.exercises : []) {
		if (exercises.length >= EXERCISES_MAX) break;
		if (!entry || typeof entry !== 'object') continue;
		const exercise = entry as Record<string, unknown>;
		const known = catalog.get(String(exercise.templateId ?? ''));
		if (!known) continue;
		const sets = (Array.isArray(exercise.sets) ? exercise.sets : [])
			.slice(0, SETS_MAX)
			.map((set) => cleanSet(set, known.kind));
		if (!sets.length) sets.push(cleanSet({}, known.kind));
		exercises.push({
			templateId: known.id,
			title: known.title,
			kind: known.kind,
			restSeconds: whole(exercise.restSeconds, REST_MAX) ?? 90,
			notes: text(exercise.notes, EXERCISE_NOTES_MAX),
			sets
		});
	}
	if (!title || !exercises.length) return null;
	return { title, notes: text(input.notes, WORKOUT_NOTES_MAX), exercises };
}

/** The body Hevy's POST /v1/routines and PUT /v1/routines/{id} take. */
export function routineBody(
	workout: Workout,
	{ forUpdate = false, folderId = null }: { forUpdate?: boolean; folderId?: number | null } = {}
) {
	return {
		routine: {
			title: workout.title,
			// Into a folder ("My Routines" without one) when it's new; an update can't move it.
			...(forUpdate ? {} : { folder_id: folderId }),
			notes: workout.notes || null,
			exercises: workout.exercises.map((exercise) => ({
				exercise_template_id: exercise.templateId,
				superset_id: null,
				rest_seconds: exercise.restSeconds,
				notes: exercise.notes || null,
				sets: exercise.sets.map((set) => ({
					type: set.type,
					weight_kg: set.weightKg,
					reps: set.reps,
					distance_meters: set.metres,
					duration_seconds: set.seconds,
					rep_range:
						set.repMin !== null && set.repMax !== null
							? { start: set.repMin, end: set.repMax }
							: null
				}))
			}))
		}
	};
}

/** "3 × 8–12 · 60 kg", "3 × 45 s", "5 × 10": an exercise's sets in a line. */
export function setsLine(exercise: WorkoutExercise): string {
	const working = exercise.sets.filter((set) => set.type !== 'warmup');
	const shown = working.length ? working : exercise.sets;
	const first = shown[0];
	if (!first) return '';
	const same = shown.every(
		(set) =>
			set.reps === first.reps &&
			set.repMin === first.repMin &&
			set.repMax === first.repMax &&
			set.seconds === first.seconds &&
			set.metres === first.metres &&
			set.weightKg === first.weightKg
	);
	const amount = (set: WorkoutSet) =>
		set.repMin !== null && set.repMax !== null
			? `${set.repMin}–${set.repMax}`
			: set.reps !== null
				? String(set.reps)
				: set.seconds !== null
					? set.seconds >= 60 && set.seconds % 60 === 0
						? `${set.seconds / 60} min`
						: `${set.seconds} s`
					: set.metres !== null
						? `${set.metres} m`
						: '';
	const weight = (set: WorkoutSet) => (set.weightKg !== null ? ` · ${set.weightKg} kg` : '');
	const warmups = exercise.sets.length - working.length;
	const warm = working.length && warmups ? ` (+${warmups} warm-up)` : '';
	if (same)
		return `${shown.length} × ${amount(first)}${weight(first)}${warm}`.replace(/ × $/, ' sets');
	return shown.map((set) => `${amount(set)}${weight(set)}`).join(', ') + warm;
}

/** Roughly how long it takes: each set's work and its rest. A guide for "about 45 min". */
export function minutesFor(workout: Workout): number {
	// About 40 seconds a set's work, its rest, and a minute between exercises to set up.
	let seconds = 0;
	for (const exercise of workout.exercises) {
		seconds += 60;
		for (const set of exercise.sets) seconds += (set.seconds ?? 40) + exercise.restSeconds;
	}
	return Math.max(5, Math.round(seconds / 60 / 5) * 5);
}

/** An empty set of the right shape for an exercise, copying the last one's numbers. */
export function nextSet(exercise: WorkoutExercise): WorkoutSet {
	const last = exercise.sets.at(-1);
	return last
		? { ...last, type: last.type === 'warmup' ? 'normal' : last.type }
		: cleanSet({}, exercise.kind);
}

/** A new exercise from the list, with three working sets to start. */
export function exerciseFrom(known: CatalogExercise): WorkoutExercise {
	const has = measures(known.kind);
	const set = cleanSet(
		{
			reps: has.reps ? 10 : null,
			seconds: has.seconds ? 45 : null,
			metres: has.metres ? 400 : null
		},
		known.kind
	);
	return {
		templateId: known.id,
		title: known.title,
		kind: known.kind,
		restSeconds: 90,
		notes: '',
		sets: [set, { ...set }, { ...set }]
	};
}

/** Rest as people say it: "45 s", "2 min", "1:15". */
export const restLabel = (seconds: number) =>
	seconds < 60
		? `${seconds} s`
		: seconds % 60
			? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
			: `${seconds / 60} min`;
