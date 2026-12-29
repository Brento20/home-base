import { error, redirect } from '@sveltejs/kit';
import type { Answer } from '#lib/features/goals/goal.js';
import {
	gettingReady,
	isOver,
	mainGoal,
	MILESTONE_MAX,
	NOTE_MAX
} from '#lib/features/goals/goal.js';
import { parseMarkForm } from '#lib/features/goals/measure.js';
import {
	addMark,
	checkInGoal,
	goEasy,
	declineGoal,
	letGoalGo,
	myGoals,
	paintGoal,
	reachGoal,
	restGoal,
	skipGoal,
	tickGoal,
	tickPart
} from '#lib/features/goals/goals.server.js';
import { saveUpAction, unsaveAction } from '#lib/features/goals/pot-actions.server.js';
import { isValidDateISO, todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/** Your goal: the one that's on, or with ?year= another year's. */
export const _read = (async ({ locals, url }) => {
	const today = todayISO();
	const goals = await myGoals(locals);
	const year = Number(url.searchParams.get('year'));
	const goal =
		goals.find((entry) => entry.year === year) ??
		// In December, the one they're in the middle of setting up comes before this year's.
		goals.find((entry) => gettingReady(entry) && !isOver(entry, today)) ??
		mainGoal(goals, today);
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

	/** "Not today", or maybe after all. */
	skip: async ({ request, locals }) => {
		const form = await request.formData();
		await skipGoal(
			locals,
			String(form.get('goalId') ?? ''),
			String(form.get('day') ?? ''),
			form.get('skip') === 'yes'
		);
	},

	/** One of its parts done, or not after all. */
	part: async ({ request, locals }) => {
		const form = await request.formData();
		await tickPart(locals, String(form.get('goalId') ?? ''), {
			index: Number(form.get('index')),
			title: String(form.get('title') ?? ''),
			done: form.get('done') === 'yes'
		});
	},

	/** What to do about a goal that's been hard to get to. Letting go is `delete`. */
	goEasy: async ({ request, locals }) => {
		const form = await request.formData();
		const said = String(form.get('to') ?? '');
		const to = said === 'smaller' || said === 'break' ? said : 'keep';
		const id = String(form.get('goalId') ?? '');
		const goal = (await myGoals(locals)).find((entry) => entry.id === id);
		await goEasy(locals, id, to);
		// Once a week can't get smaller, but the step can, and only they can pick it.
		if (to === 'smaller' && goal?.times === 1) redirect(303, `/goal/edit?year=${goal.year}`);
	},

	saveUp: saveUpAction,
	unsave: unsaveAction,

	/** The Daruma's first eye: the goal starts. */
	paint: async ({ request, locals }) => {
		await paintGoal(locals, String((await request.formData()).get('goalId') ?? ''));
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
	},

	/** Let go. A pot with money in it stays, so they land where it is. */
	delete: async ({ url, locals, cookies }) => {
		const id = url.searchParams.get('id') ?? '';
		const goal = (await myGoals(locals)).find((entry) => entry.id === id);
		const potKept = await letGoalGo(locals, id);
		// And Today doesn't turn round and offer them another for that year.
		if (goal) declineGoal(cookies, goal.year);
		// Back to the first screen, not out of goals: they may want to start again. One that was
		// finished with is only being tidied away, so there's nothing to say about it.
		if (!goal || goal.reachedOn || isOver(goal, todayISO())) redirect(303, '/goal');
		redirect(303, `/goal?after=letgo${potKept ? `&pot=${encodeURIComponent(id)}` : ''}`);
	}
};
