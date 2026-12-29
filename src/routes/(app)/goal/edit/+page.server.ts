import { fail, redirect } from '@sveltejs/kit';
import { parseGoalForm } from '#lib/features/goals/form.js';
import { mainGoal, milestoneDate, milestoneDue } from '#lib/features/goals/goal.js';
import { myGoals, updateGoal } from '#lib/features/goals/goals.server.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

const EXTRAS = ['reminder', 'parts', 'money', 'stop', 'why'] as const;

/** Changing a goal: the one that's on, or with ?year= the one that's coming (in December). */
export const _read = (async ({ locals, url }) => {
	const today = todayISO();
	const goals = await myGoals(locals);
	const year = Number(url.searchParams.get('year'));
	const goal = year ? goals.find((entry) => entry.year === year) : mainGoal(goals, today);
	if (!goal) redirect(303, '/goal');
	const from = today > goal.startsOn ? today : goal.startsOn;
	return {
		/** Just one of the extras, sent here from the goal's page to add it. */
		opens: EXTRAS.find((extra) => extra === url.searchParams.get('open')) ?? null,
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
		const id = String(form.get('goalId') ?? '');
		await updateGoal(locals, id, input);
		// In December there can be two: back to the one they were changing.
		const goal = (await myGoals(locals)).find((entry) => entry.id === id);
		redirect(303, goal ? `/goal?year=${goal.year}` : '/goal');
	}
};
