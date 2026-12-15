/**
 * Workouts as logged in Hevy, kept small (hevy_workouts.exercises), and what can be read off them:
 * the volume lifted, each lift's best set, and personal bests.
 */

export interface LoggedSet {
	type: string;
	weightKg: number | null;
	reps: number | null;
	seconds: number | null;
	metres: number | null;
	rpe: number | null;
}

export interface LoggedExercise {
	templateId: string;
	title: string;
	sets: LoggedSet[];
}

export interface LoggedWorkout {
	id: string;
	routineId: string | null;
	title: string;
	startedAt: string;
	endedAt: string | null;
	exercises: LoggedExercise[];
}

const num = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) ? value : null;

/** A workout as Hevy sends it (GET /v1/workouts, or a change-feed event), or null. */
export function readLogged(raw: unknown): LoggedWorkout | null {
	if (!raw || typeof raw !== 'object') return null;
	const entry = raw as Record<string, unknown>;
	if (typeof entry.id !== 'string' || typeof entry.start_time !== 'string') return null;
	return {
		id: entry.id.slice(0, 64),
		routineId: typeof entry.routine_id === 'string' ? entry.routine_id.slice(0, 64) : null,
		title: String(entry.title ?? '').slice(0, 120),
		startedAt: entry.start_time,
		endedAt: typeof entry.end_time === 'string' ? entry.end_time : null,
		exercises: (Array.isArray(entry.exercises) ? entry.exercises : []).flatMap((raw) => {
			const exercise = raw as Record<string, unknown>;
			if (typeof exercise.exercise_template_id !== 'string') return [];
			return [
				{
					templateId: exercise.exercise_template_id.slice(0, 64),
					title: String(exercise.title ?? '').slice(0, 100),
					sets: (Array.isArray(exercise.sets) ? exercise.sets : []).slice(0, 30).map((raw) => {
						const set = raw as Record<string, unknown>;
						return {
							type: String(set.type ?? 'normal'),
							weightKg: num(set.weight_kg),
							reps: num(set.reps),
							seconds: num(set.duration_seconds),
							metres: num(set.distance_meters),
							rpe: num(set.rpe)
						};
					})
				}
			];
		})
	};
}

/** Sets that count: not warm-ups. */
export const working = (sets: LoggedSet[]) => sets.filter((set) => set.type !== 'warmup');

/** Estimated one-rep max (Epley), for comparing sets of different reps. Null past 12 reps. */
export function oneRepMax(set: Pick<LoggedSet, 'weightKg' | 'reps'>): number | null {
	if (!set.weightKg || !set.reps || set.reps > 12) return null;
	return set.reps === 1 ? set.weightKg : set.weightKg * (1 + set.reps / 30);
}

/** The set that's best by estimated max: "80 kg × 6". */
export function bestSet(sets: LoggedSet[]) {
	let best: { set: LoggedSet; max: number } | null = null;
	for (const set of working(sets)) {
		const max = oneRepMax(set);
		if (max !== null && (!best || max > best.max)) best = { set, max };
	}
	return (
		best && {
			max: Math.round(best.max * 10) / 10,
			label: `${best.set.weightKg} kg × ${best.set.reps}`
		}
	);
}

/** Kilos moved: weight × reps over the working sets. */
export const volume = (workout: Pick<LoggedWorkout, 'exercises'>) =>
	Math.round(
		workout.exercises.reduce(
			(total, exercise) =>
				total +
				working(exercise.sets).reduce((sum, set) => sum + (set.weightKg ?? 0) * (set.reps ?? 0), 0),
			0
		)
	);

export const minutesOf = (workout: Pick<LoggedWorkout, 'startedAt' | 'endedAt'>) =>
	workout.endedAt
		? Math.max(
				1,
				Math.round((Date.parse(workout.endedAt) - Date.parse(workout.startedAt)) / 60_000)
			)
		: null;

/** The sets of one exercise across workouts, newest first, as the progression reads them. */
export function historyOf(workouts: LoggedWorkout[], templateId: string) {
	return workouts
		.filter((workout) => workout.exercises.some((exercise) => exercise.templateId === templateId))
		.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
		.map((workout) => ({
			workoutId: workout.id,
			at: workout.startedAt,
			sets: workout.exercises
				.filter((exercise) => exercise.templateId === templateId)
				.flatMap((exercise) => exercise.sets)
		}));
}

/** "1.2 t" or "860 kg". */
export const formatVolume = (kg: number) =>
	kg >= 1000 ? `${(Math.round(kg / 100) / 10).toLocaleString('en-AU')} t` : `${kg} kg`;
