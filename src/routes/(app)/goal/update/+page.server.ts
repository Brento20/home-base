import { error, redirect } from '@sveltejs/kit';
import type { Answer } from '#lib/features/goals/goal.js';
import { mainGoal, MILESTONE_MAX, NOTE_MAX, reviewMonth } from '#lib/features/goals/goal.js';
import { addMark, checkInGoal, myGoals } from '#lib/features/goals/goals.server.js';
import { parseMarkForm } from '#lib/features/goals/measure.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/** Last month's update, or the goal when there isn't one waiting. */
export const _read = (async ({ locals }) => {
	const today = todayISO();
	const goal = mainGoal(await myGoals(locals), today);
	const month = goal && reviewMonth(goal, today);
	if (!goal || !month) redirect(303, '/goal');
	return { goal, month, today };
}) satisfies PageServerLoad;

export const actions: Actions = {
	lookBack: async ({ request, locals }) => {
		const form = await request.formData();
		const said = String(form.get('answer') ?? '');
		const answer: Answer = said === 'easier' || said === 'more' ? said : 'keep';
		const id = String(form.get('goalId') ?? '');
		// Where it's at now, if they're keeping track and filled it in.
		if (String(form.get('value') ?? '').trim()) {
			const measure = (await myGoals(locals)).find((entry) => entry.id === id)?.measure;
			const { mark, errors } = parseMarkForm(form, measure?.kind ?? 'number', todayISO());
			if (errors.value) error(400, errors.value);
			if (measure) await addMark(locals, id, { ...mark, note: '' });
		}
		await checkInGoal(locals, id, {
			month: String(form.get('month') ?? ''),
			answer,
			note: String(form.get('note') ?? '')
				.trim()
				.slice(0, NOTE_MAX),
			milestone: form.has('milestone')
				? String(form.get('milestone')).trim().slice(0, MILESTONE_MAX)
				: null
		});
		// Already once a week: easier means a smaller step, which only they can pick.
		if (answer === 'easier' && form.get('times') === '1') {
			const goal = (await myGoals(locals)).find((entry) => entry.id === id);
			redirect(303, goal ? `/goal/edit?year=${goal.year}` : '/goal/edit');
		}
		const month = String(form.get('month') ?? '');
		const goal = (await myGoals(locals)).find((entry) => entry.id === id);
		redirect(303, `/goal?${goal ? `year=${goal.year}&` : ''}done=${encodeURIComponent(month)}`);
	}
};
