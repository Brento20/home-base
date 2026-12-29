import { error, fail, redirect } from '@sveltejs/kit';
import { parseMoney } from '#lib/features/expenses/money.js';
import type { Answer } from '#lib/features/goals/goal.js';
import { mainGoal, MILESTONE_MAX, NOTE_MAX, POT_MAX_CENTS } from '#lib/features/goals/goal.js';
import {
	checkInGoal,
	deleteGoal,
	myGoals,
	reachGoal,
	removeSaving,
	restGoal,
	saveUp,
	tickGoal
} from '#lib/features/goals/goals.server.js';
import { isValidDateISO, todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/** Your goal: the one that's on, or with ?year= another year's. */
export const _read = (async ({ locals, url }) => {
	const today = todayISO();
	const goals = await myGoals(locals);
	const year = Number(url.searchParams.get('year'));
	const goal = goals.find((entry) => entry.year === year) ?? mainGoal(goals, today);
	return { today, goal, others: goals.filter((entry) => entry !== goal) };
}) satisfies PageServerLoad;

export const actions: Actions = {
	/** A day ticked, or its tick taken back. Today's card posts here too. */
	tick: async ({ request, locals }) => {
		const form = await request.formData();
		const day = String(form.get('day') ?? '');
		if (!isValidDateISO(day)) error(400, 'That day doesn’t look right.');
		await tickGoal(locals, String(form.get('goalId') ?? ''), day, form.get('done') === 'yes');
	},

	rest: async ({ request, locals }) => {
		const form = await request.formData();
		await restGoal(locals, String(form.get('goalId') ?? ''), form.get('off') === 'yes');
	},

	/** Money into the savings pot, or out of it. */
	saveUp: async ({ request, locals }) => {
		const form = await request.formData();
		const cents = parseMoney(String(form.get('amount') ?? ''));
		if (!cents || cents > POT_MAX_CENTS) return fail(400, { savings: 'How much?' });
		const problem = await saveUp(
			locals,
			String(form.get('goalId') ?? ''),
			form.get('way') === 'out' ? -cents : cents
		);
		if (problem) return fail(400, { savings: problem });
	},

	unsave: async ({ request, locals }) => {
		const form = await request.formData();
		await removeSaving(locals, String(form.get('goalId') ?? ''), String(form.get('entry') ?? ''));
	},

	/** The Daruma's second eye, painted or taken back. */
	reach: async ({ request, locals }) => {
		const form = await request.formData();
		await reachGoal(locals, String(form.get('goalId') ?? ''), form.get('reached') === 'yes');
	},

	lookBack: async ({ request, locals }) => {
		const form = await request.formData();
		const said = String(form.get('answer') ?? '');
		const answer: Answer = said === 'easier' || said === 'more' ? said : 'keep';
		await checkInGoal(locals, String(form.get('goalId') ?? ''), {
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
		if (answer === 'easier' && form.get('times') === '1') redirect(303, '/goal/edit');
	},

	delete: async ({ url, locals }) => {
		await deleteGoal(locals, url.searchParams.get('id') ?? '');
		redirect(303, '/');
	}
};
