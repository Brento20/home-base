import { redirect } from '@sveltejs/kit';
import { deleteGoal, myPots } from '#lib/features/goals/goals.server.js';
import { saveUpAction, unsaveAction } from '#lib/features/goals/pot-actions.server.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/** A savings pot whose goal was let go. */
export const _read = (async ({ locals, params }) => {
	const pot = (await myPots(locals)).find((entry) => entry.id === params.id);
	if (!pot) redirect(303, '/money');
	return { today: todayISO(), pot };
}) satisfies PageServerLoad;

export const actions: Actions = {
	saveUp: saveUpAction,
	unsave: unsaveAction,

	delete: async ({ params, locals }) => {
		await deleteGoal(locals, params.id);
		redirect(303, '/money');
	}
};
