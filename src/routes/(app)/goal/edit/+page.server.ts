import { fail, redirect } from '@sveltejs/kit';
import { parseGoalForm } from '#lib/features/goals/form.js';
import { mainGoal, milestoneDate, milestoneDue } from '#lib/features/goals/goal.js';
import { myGoals, updateGoal } from '#lib/features/goals/goals.server.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/** Changing a goal: the one that's on, or with ?year= the one that's coming (in December). */
export const _read = (async ({ locals, url }) => {
	const today = todayISO();
	const goals = await myGoals(locals);
	const year = Number(url.searchParams.get('year'));
	const goal = year ? goals.find((entry) => entry.year === year) : mainGoal(goals, today);
	if (!goal) redirect(303, '/goal');
	const from = today > goal.startsOn ? today : goal.startsOn;
	const open = url.searchParams.get('open');
	return {
		/** Something to have open: sent here from the goal's page to add it. */
		opens: open === 'parts' ? ('parts' as const) : open === 'money' ? ('money' as const) : null,
		goal,
		from,
		stopBy: milestoneDue(goal, today) ? milestoneDate(from) : goal.milestoneBy!
	};
}) satisfies PageServerLoad;

export const actions: Actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const { input, errors, valid } = parseGoalForm(form);
		if (!valid) return fail(400, { errors });
		await updateGoal(locals, String(form.get('goalId') ?? ''), input);
		redirect(303, '/goal');
	}
};
