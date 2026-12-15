import { fail, redirect } from '@sveltejs/kit';
import { getHousehold } from '#lib/features/household/household.server.js';
import { HEVY_PROBLEMS, HevyError, myHevy, sendToHevy } from '#lib/features/hevy/hevy.server.js';
import { getWorkout, rememberRoutine } from '#lib/features/hevy/workouts.server.js';
import { completeTask, deleteTask } from '#lib/features/tasks/tasks.server.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * A workout: each exercise with its sets, and Send to Hevy (a new routine the first time, the
 * same routine updated after). Only the person it's for sends or changes it: it's their Hevy.
 */
export const load: PageServerLoad = async ({ locals, params }) => {
	const [task, { household, me }, link] = await Promise.all([
		getWorkout(locals, params.id),
		getHousehold(locals),
		myHevy(locals)
	]);
	const mine = task.assigneeId === me.id;
	// A session of your own training plan opens as that session, with last time's sets.
	if (mine && task.session && !task.completedAt) {
		const key = task.session.split(':').at(-1);
		if (key) redirect(303, `/training/session/${key}`);
	}
	return {
		task,
		mine,
		connected: Boolean(link),
		person: household.members.find((member) => member.id === task.assigneeId) ?? null
	};
};

async function mineOrFail(locals: App.Locals, id: string) {
	const [task, { me }] = await Promise.all([getWorkout(locals, id), getHousehold(locals)]);
	return task.assigneeId === me.id ? task : null;
}

export const actions: Actions = {
	send: async ({ locals, params }) => {
		const task = await mineOrFail(locals, params.id);
		if (!task) return fail(403, { send: { message: 'Only the person it’s for can send it.' } });
		try {
			const routineId = await sendToHevy(locals, task.workout, task.hevyRoutineId);
			if (routineId !== task.hevyRoutineId) await rememberRoutine(locals, task.id, routineId);
			return { sent: task.hevyRoutineId ? ('updated' as const) : ('added' as const) };
		} catch (problem) {
			if (problem instanceof HevyError)
				return fail(problem.problem === 'signed-out' ? 403 : 502, {
					send: { message: HEVY_PROBLEMS[problem.problem] }
				});
			throw problem;
		}
	},

	done: async ({ locals, params }) => {
		await completeTask(locals, params.id);
		redirect(303, '/');
	},

	delete: async ({ locals, params }) => {
		const task = await mineOrFail(locals, params.id);
		if (!task) return fail(403, { send: { message: 'Only the person it’s for can delete it.' } });
		await deleteTask(locals, params.id);
		redirect(303, '/lists/tasks');
	}
};
