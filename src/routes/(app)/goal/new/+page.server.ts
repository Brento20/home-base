import { fail, redirect } from '@sveltejs/kit';
import { draftGoal } from '#lib/features/goals/builder.server.js';
import { parseGoalForm } from '#lib/features/goals/form.js';
import { goalYearFor, milestoneDate, startFor } from '#lib/features/goals/goal.js';
import { createGoal, myGoals } from '#lib/features/goals/goals.server.js';
import { aiConfigured } from '#lib/server/ai.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/** Setting a goal: for this year, or from December for the next. One a year, so a second visit goes to it. */
export const _read = (async ({ locals }) => {
	const today = todayISO();
	const year = goalYearFor(today);
	if ((await myGoals(locals)).some((goal) => goal.year === year)) redirect(303, '/goal');
	return { year, stopBy: milestoneDate(startFor(year, today)) };
}) satisfies PageServerLoad;

export const actions: Actions = {
	create: async ({ request, locals }) => {
		const { input, errors, valid } = parseGoalForm(await request.formData());
		if (!valid) return fail(400, { errors });
		const problem = await createGoal(locals, input);
		if (problem) return fail(400, { message: problem });
		redirect(303, '/goal');
	},

	/** The AI helper: a rough idea in, a goal with one small step out, to check and change. */
	describe: async ({ request }) => {
		const text = String((await request.formData()).get('text') ?? '')
			.trim()
			.slice(0, 300);
		if (!aiConfigured || !text) return { assist: 'failed' as const };
		const draft = await draftGoal(text);
		if (!draft) return { assist: 'failed' as const };
		return { assist: 'filled' as const, draft };
	}
};
