import { error, fail, redirect } from '@sveltejs/kit';
import { getHousehold } from '#lib/features/household/household.server.js';
import { myExercises } from '#lib/features/hevy/hevy.server.js';
import { cleanWorkout } from '#lib/features/hevy/workout.js';
import { dueFromForm, getWorkout, updateWorkout } from '#lib/features/hevy/workouts.server.js';
import { todayISO, addDays } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/** Changing a workout: the same editor as a new one. Its Hevy routine follows on the next send. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const [task, { me }] = await Promise.all([getWorkout(locals, params.id), getHousehold(locals)]);
	if (task.assigneeId !== me.id) error(403, 'Only the person it’s for can change it.');
	const today = todayISO();
	const due = !task.dueOn
		? 'none'
		: task.dueOn === today
			? 'today'
			: task.dueOn === addDays(today, 1)
				? 'tomorrow'
				: 'date';
	return {
		task,
		catalog: await myExercises(locals),
		due,
		dueDate: due === 'date' ? task.dueOn! : ''
	};
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const form = await request.formData();
		const [task, { me }, catalog] = await Promise.all([
			getWorkout(locals, params.id),
			getHousehold(locals),
			myExercises(locals)
		]);
		if (task.assigneeId !== me.id) error(403, 'Only the person it’s for can change it.');
		let raw: unknown = null;
		try {
			raw = JSON.parse(String(form.get('workout') ?? 'null'));
		} catch {
			raw = null;
		}
		const workout = cleanWorkout(raw, new Map(catalog.map((exercise) => [exercise.id, exercise])));
		const dueOn = dueFromForm(form);
		if (!workout || dueOn === undefined)
			return fail(400, {
				kept: raw,
				due: String(form.get('due') ?? 'today'),
				dueDate: String(form.get('dueDate') ?? ''),
				error: !workout
					? 'Give the session a name, and keep at least one exercise.'
					: 'That date doesn’t look right.'
			});
		await updateWorkout(locals, params.id, workout, dueOn);
		redirect(303, `/workout/${params.id}`);
	}
};
