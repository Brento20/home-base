import { bestSet, minutesOf, volume, working } from '#lib/features/training/logged.js';
import { getLogged } from '#lib/features/training/training.server.js';
import type { PageServerLoad } from './$types';

/** A logged workout: each exercise's sets as done, and what home base made of it. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { workout, review } = await getLogged(locals, params.id);
	return {
		workout: {
			title: workout.title || 'Workout',
			startedAt: workout.startedAt,
			minutes: minutesOf(workout),
			volume: volume(workout),
			fromPlan: Boolean(review)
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
				best: result?.best ?? null,
				top: bestSet(exercise.sets)?.label ?? null,
				outcome: result?.outcome ?? null,
				next: result?.next ?? null
			};
		}),
		review: review && { up: review.up, eased: review.eased, bests: review.bests }
	};
};
