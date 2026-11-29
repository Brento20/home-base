import { fail } from '@sveltejs/kit';
import { getHousehold } from '#lib/features/household/household.server.js';
import {
	completeTask,
	createTask,
	deleteTask,
	parseTaskForm,
	reopenTask
} from '#lib/features/tasks/tasks.server.js';
import { rememberStarted } from '#lib/features/today/start.server.js';
import type { Actions } from './$types';

// Today's data comes from /screen/today and /screen/feed (+page.ts, src/lib/screens).
export const actions: Actions = {
	dismissStart: async ({ cookies }) => {
		rememberStarted(cookies);
		return { dismissed: true };
	},

	/** Task on the add bar: just the name, for anyone, no date. */
	addTask: async ({ request, locals }) => {
		const { household } = await getHousehold(locals);
		const form = await request.formData();
		// Only the name comes from this bar, whatever else is posted.
		const only = new FormData();
		only.set('title', String(form.get('title') ?? ''));
		const { input, errors, values, valid } = parseTaskForm(only, household.members);
		if (!valid) return fail(400, { addBar: { title: values.title }, addBarErrors: errors });
		const id = await createTask(locals, input);
		// For the "Added to Tasks · Undo" toast.
		return { added: { id, title: input.title } };
	},

	/** The Undo in the toast straight after adding: the task goes again. */
	undoAdd: async ({ request, locals }) => {
		const taskId = String((await request.formData()).get('taskId') ?? '');
		if (!taskId) return fail(400, { message: 'Missing task.' });
		await deleteTask(locals, taskId);
	},

	completeTask: async ({ request, locals }) => {
		const form = await request.formData();
		const taskId = String(form.get('taskId') ?? '');
		if (!taskId) return fail(400, { message: 'Missing task.' });
		await completeTask(locals, taskId);
		// For the "Ticked off · Undo" toast.
		return { ticked: { id: taskId, title: String(form.get('title') ?? '').slice(0, 160) } };
	},

	/** The Undo in the toast after ticking a chore off a card. */
	undoTask: async ({ request, locals }) => {
		const taskId = String((await request.formData()).get('taskId') ?? '');
		if (!taskId) return fail(400, { message: 'Missing task.' });
		await reopenTask(locals, taskId);
	}
};
