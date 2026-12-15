import { error } from '@sveltejs/kit';
import { myExercises } from '#lib/features/hevy/hevy.server.js';
import { bestSet, historyOf, liftLine, working } from '#lib/features/training/logged.js';
import { targetLine } from '#lib/features/training/progress.js';
import { myBlocks, myWorkouts } from '#lib/features/training/training.server.js';
import type { PageServerLoad } from './$types';

/**
 * One lift over time: its best estimated max each session as a line (the same chart as Money's
 * spending pace), the target it's on now, and each session's sets.
 */
export const load: PageServerLoad = async ({ locals, params }) => {
	const [workouts, catalog, { active }] = await Promise.all([
		myWorkouts(locals, 200),
		myExercises(locals),
		myBlocks(locals)
	]);
	const exercise = catalog.find((entry) => entry.id === params.id);
	const history = historyOf(workouts, params.id);
	if (!exercise && !history.length) error(404, 'That lift isn’t in your Hevy.');
	const planned = active?.plan.sessions
		.flatMap((session) => session.workout.exercises)
		.find((entry) => entry.templateId === params.id);
	return {
		title: exercise?.title ?? 'Lift',
		muscle: exercise?.muscle ?? null,
		target: planned ? targetLine(planned) : null,
		best: active?.plan.progress[params.id]?.bestSet ?? null,
		line: liftLine(workouts, params.id).map((entry) => ({
			at: entry.at,
			max: entry.best.max,
			label: entry.best.label
		})),
		sessions: history.slice(0, 12).map((entry) => ({
			workoutId: entry.workoutId,
			at: entry.at,
			best: bestSet(entry.sets)?.label ?? null,
			sets: working(entry.sets).map((set) =>
				set.weightKg !== null && set.reps !== null
					? `${set.weightKg}×${set.reps}`
					: set.reps !== null
						? `${set.reps}`
						: set.seconds !== null
							? `${set.seconds}s`
							: ''
			)
		}))
	};
};
