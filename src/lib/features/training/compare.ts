/**
 * A logged workout against the last time you did the same one: the same Hevy routine, or failing
 * that the same name. The volume and time then and now, the lifts that beat everything before
 * them, and sets by body group with how each moved. What the workout summary page shows.
 */
import type { CatalogExercise } from '#lib/features/hevy/workout.js';
import { bestSet, minutesOf, volume, working, type LoggedWorkout } from './logged.js';
import { groupSets, muscleCounts, type BodyGroup } from './program.js';

/** Names too plain to say two workouts were the same one. */
const PLAIN = new Set(['', 'workout', 'morning workout', 'afternoon workout', 'evening workout']);
const named = (title: string) => title.trim().toLowerCase();

export function sameWorkout(a: LoggedWorkout, b: LoggedWorkout) {
	if (a.routineId && b.routineId) return a.routineId === b.routineId;
	return !PLAIN.has(named(a.title)) && named(a.title) === named(b.title);
}

/** The most recent earlier workout that was the same one, or null. */
export function previousOf(workout: LoggedWorkout, others: LoggedWorkout[]) {
	return (
		others
			.filter((other) => other.id !== workout.id && other.startedAt < workout.startedAt)
			.filter((other) => sameWorkout(workout, other))
			.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null
	);
}

export interface NewBest {
	templateId: string;
	title: string;
	/** "100 kg × 5" */
	label: string;
	weightKg: number;
	reps: number;
	/** On the best before it: "2.5 kg", "2 reps", or null when it's better some other way. */
	gain: string | null;
}

const kilos = (kg: number) => `${Math.round(kg * 100) / 100} kg`;

/**
 * Lifts whose best set (by estimated max) beats every earlier one we have. A lift done for the
 * first time isn't a best: there's nothing to beat yet.
 */
export function newBests(workout: LoggedWorkout, others: LoggedWorkout[]): NewBest[] {
	const earlier = others.filter((other) => other.startedAt < workout.startedAt);
	return workout.exercises.flatMap((exercise) => {
		const now = bestSet(exercise.sets);
		if (!now) return [];
		let before: ReturnType<typeof bestSet> = null;
		for (const other of earlier)
			for (const done of other.exercises) {
				if (done.templateId !== exercise.templateId) continue;
				const best = bestSet(done.sets);
				if (best && (!before || best.max > before.max)) before = best;
			}
		if (!before || now.max <= before.max) return [];
		const gain =
			now.weightKg > before.weightKg
				? kilos(now.weightKg - before.weightKg)
				: now.weightKg === before.weightKg && now.reps > before.reps
					? `${now.reps - before.reps} rep${now.reps - before.reps === 1 ? '' : 's'}`
					: null;
		return [
			{
				templateId: exercise.templateId,
				title: exercise.title,
				label: now.label,
				weightKg: now.weightKg,
				reps: now.reps,
				gain
			}
		];
	});
}

const counted = (workout: LoggedWorkout) =>
	workout.exercises.map((exercise) => ({
		templateId: exercise.templateId,
		sets: working(exercise.sets).length
	}));

export interface WorkoutSummary {
	previous: { id: string; startedAt: string } | null;
	volume: { now: number; then: number | null };
	minutes: { now: number | null; then: number | null };
	sets: { now: number; then: number | null };
	bests: NewBest[];
	/** Body groups worked now or last time, busiest first; change is null with nothing to compare. */
	groups: { key: BodyGroup; label: string; sets: number; change: number | null }[];
	/** For the body map: Hevy muscle → sets, helpers at half. */
	load: Record<string, number>;
}

export function summarise(
	workout: LoggedWorkout,
	others: LoggedWorkout[],
	catalog: ReadonlyMap<string, CatalogExercise>
): WorkoutSummary {
	const previous = previousOf(workout, others);
	const now = muscleCounts(counted(workout), catalog);
	const nowGroups = groupSets(now.primary);
	const thenGroups = previous ? groupSets(muscleCounts(counted(previous), catalog).primary) : null;
	const total = (entry: LoggedWorkout) =>
		entry.exercises.reduce((sum, exercise) => sum + working(exercise.sets).length, 0);
	return {
		previous: previous && { id: previous.id, startedAt: previous.startedAt },
		volume: { now: volume(workout), then: previous ? volume(previous) : null },
		minutes: { now: minutesOf(workout), then: previous ? minutesOf(previous) : null },
		sets: { now: total(workout), then: previous ? total(previous) : null },
		bests: newBests(workout, others),
		groups: nowGroups
			.map((group, index) => {
				const then = thenGroups?.[index].sets ?? null;
				return { ...group, change: then === null ? null : group.sets - then };
			})
			.filter((group) => group.sets > 0 || (group.change ?? 0) < 0)
			.sort((a, b) => b.sets - a.sets),
		load: now.load
	};
}

/** "yesterday", "5 days ago", "a week ago": how long since, by the home's calendar days. */
export function sinceLabel(days: number) {
	if (days <= 0) return 'earlier today';
	if (days === 1) return 'yesterday';
	if (days === 7) return 'a week ago';
	if (days === 14) return 'two weeks ago';
	if (days < 31) return `${days} days ago`;
	const months = Math.round(days / 30);
	return months <= 1 ? 'a month ago' : `${months} months ago`;
}
