import { error, fail, redirect } from '@sveltejs/kit';
import { myExercises } from '#lib/features/hevy/hevy.server.js';
import { minutesFor } from '#lib/features/hevy/workout.js';
import { createWorkout } from '#lib/features/hevy/workouts.server.js';
import { historyOf, working } from '#lib/features/training/logged.js';
import { groupSets, muscleLoad, muscleSets } from '#lib/features/training/program.js';
import { targetLine } from '#lib/features/training/progress.js';
import { adjustSession, myBlocks, myWorkouts } from '#lib/features/training/training.server.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/** A session of the running block: each lift's target and how it went last time. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { active } = await myBlocks(locals);
	const session = active?.plan.sessions.find((entry) => entry.key === params.key);
	if (!active || !session) error(404, 'That session isn’t in your plan.');
	const [workouts, catalog] = await Promise.all([myWorkouts(locals, 40), myExercises(locals)]);
	const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
	const today = todayISO();
	return {
		session: {
			key: session.key,
			title: session.title,
			weekday: session.weekday,
			focus: session.focus,
			minutes: minutesFor(session.workout),
			notes: session.workout.notes
		},
		load: muscleLoad([session], byId),
		groups: groupSets(muscleSets([session], byId)),
		lighter: Boolean(active.deloadUntil && active.deloadUntil >= today),
		exercises: session.workout.exercises.map((exercise) => {
			const last = historyOf(workouts, exercise.templateId)[0];
			const sets = last ? working(last.sets) : [];
			return {
				title: exercise.title,
				sets: exercise.sets.filter((set) => set.type !== 'warmup').length,
				warmups: exercise.sets.filter((set) => set.type === 'warmup').length,
				target: targetLine(exercise),
				rest: exercise.restSeconds,
				notes: exercise.notes,
				last: sets.length
					? sets
							.map((set) =>
								set.weightKg !== null && set.reps !== null
									? `${set.weightKg}×${set.reps}`
									: set.reps !== null
										? `${set.reps}`
										: set.seconds !== null
											? `${set.seconds}s`
											: ''
							)
							.filter(Boolean)
							.join(' · ')
					: null
			};
		})
	};
};

export const actions: Actions = {
	adjust: async ({ request, locals, params }) => {
		const form = await request.formData();
		const asked = Number(form.get('minutes'));
		// The choices are 20, 30 and 45; anything else that comes in is kept sensible.
		const minutes = Number.isFinite(asked) && asked > 0 ? Math.min(Math.max(asked, 10), 120) : null;
		const sore = String(form.get('sore') ?? '')
			.trim()
			.slice(0, 120);
		if (!minutes && !sore) return fail(400, { message: 'Pick a time or say what’s sore.' });
		const workout = await adjustSession(locals, params.key, { minutes, sore });
		if (!workout) return fail(503, { message: 'Couldn’t adjust it just now. Try again soon.' });
		const id = await createWorkout(locals, workout, todayISO());
		redirect(303, `/workout/${id}`);
	}
};
