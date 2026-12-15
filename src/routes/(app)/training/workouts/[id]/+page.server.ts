import { myExercises } from '#lib/features/hevy/hevy.server.js';
import { sinceLabel, summarise } from '#lib/features/training/compare.js';
import { workoutHeart } from '#lib/features/training/health.js';
import { myHealth } from '#lib/features/training/health.server.js';
import { working } from '#lib/features/training/logged.js';
import { getLogged, myWorkouts } from '#lib/features/training/training.server.js';
import { daysBetween, zonedParts } from '#lib/time.js';
import type { PageServerLoad } from './$types';

/**
 * A logged workout against the last time you did the same one: volume and time then and now,
 * new bests, sets by body group and how each moved, heart rate if Apple Health sent it, then
 * each exercise's sets and (for a planned session) what happens next time.
 */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { workout, review } = await getLogged(locals, params.id);
	// Heart rate and energy from Apple Health (Preferences › Apple Health), if it sends them.
	const start = Date.parse(workout.startedAt);
	const end = workout.endedAt ? Date.parse(workout.endedAt) : start + 90 * 60_000;
	const [readings, earlier, catalog] = await Promise.all([
		myHealth(locals, new Date(start - 60_000).toISOString(), new Date(end + 60_000).toISOString()),
		// Enough history for "the last time" and for bests; older than this is a long way back.
		myWorkouts(locals, 60, workout.startedAt),
		myExercises(locals)
	]);
	const summary = summarise(
		workout,
		earlier,
		new Map(catalog.map((exercise) => [exercise.id, exercise]))
	);
	const day = (iso: string) => zonedParts(new Date(iso)).date;
	const bests = new Map(summary.bests.map((best) => [best.templateId, best]));
	return {
		heart: workoutHeart(readings, workout.startedAt, workout.endedAt),
		workout: {
			title: workout.title || 'Workout',
			startedAt: workout.startedAt
		},
		summary: {
			...summary,
			since: summary.previous
				? sinceLabel(daysBetween(day(summary.previous.startedAt), day(workout.startedAt)))
				: null
		},
		exercises: workout.exercises.map((exercise) => {
			const result = review?.lifts.find((lift) => lift.templateId === exercise.templateId) ?? null;
			return {
				title: exercise.title,
				sets: working(exercise.sets).map((set) =>
					set.weightKg !== null && set.reps !== null
						? `${set.weightKg} × ${set.reps}`
						: set.reps !== null
							? `${set.reps} reps`
							: set.seconds !== null
								? `${set.seconds} s`
								: set.metres !== null
									? `${set.metres} m`
									: '–'
				),
				best: bests.has(exercise.templateId),
				outcome: result?.outcome ?? null,
				next: result?.next ?? null
			};
		})
	};
};
