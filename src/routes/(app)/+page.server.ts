import { fail } from '@sveltejs/kit';
import { completeTask, reopenTask } from '#lib/features/tasks/tasks.server.js';
import { rememberStarted } from '#lib/features/today/start.server.js';
import type { Actions } from './$types';

// Today's data comes from /screen/today and /screen/feed (+page.ts, src/lib/screens).
export const actions: Actions = {
	dismissStart: async ({ cookies }) => {
		rememberStarted(cookies);
		return { dismissed: true };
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
