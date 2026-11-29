import { fail } from '@sveltejs/kit';
import { getHousehold } from '#lib/features/household/household.server.js';
import {
	completeTask,
	reopenTask,
	createTask,
	parseTaskForm
} from '#lib/features/tasks/tasks.server.js';
import type { Actions } from './$types';

export const actions: Actions = {
	add: async ({ request, locals }) => {
		const { household } = await getHousehold(locals);
		const { input, errors, values, valid } = parseTaskForm(
			await request.formData(),
			household.members
		);
		if (!valid) return fail(400, { values, errors });

		await createTask(locals, input);
		return { added: input.title };
	},

	/** The Undo in the toast after ticking something off. */
	undo: async ({ request, locals }) => {
		const taskId = String((await request.formData()).get('taskId') ?? '');
		if (!taskId) return fail(400, { message: 'Missing task.' });
		await reopenTask(locals, taskId);
	},

	complete: async ({ request, locals }) => {
		const form = await request.formData();
		const taskId = String(form.get('taskId') ?? '');
		if (!taskId) return fail(400, { message: 'Missing task.' });
		await completeTask(locals, taskId);
		// For the "Ticked off · Undo" toast.
		return { ticked: { id: taskId, title: String(form.get('title') ?? '').slice(0, 160) } };
	}
};
