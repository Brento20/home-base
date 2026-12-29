import { error, fail, redirect } from '@sveltejs/kit';
import { mainGoal } from '#lib/features/goals/goal.js';
import { addMark, myGoals, removeMark, setMeasure } from '#lib/features/goals/goals.server.js';
import { parseMarkForm, parseMeasure } from '#lib/features/goals/measure.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/** What a goal's being measured by: the one that's on, or with ?year= another year's. */
export const _read = (async ({ locals, url }) => {
	const today = todayISO();
	const goals = await myGoals(locals);
	const year = Number(url.searchParams.get('year'));
	const goal = year ? goals.find((entry) => entry.year === year) : mainGoal(goals, today);
	if (!goal) redirect(303, '/goal');
	return { goal, today };
}) satisfies PageServerLoad;

async function goalIn(locals: App.Locals, form: FormData) {
	const id = String(form.get('goalId') ?? '');
	const goal = (await myGoals(locals)).find((entry) => entry.id === id);
	if (!goal) error(404, 'That goal isn’t here any more.');
	return goal;
}

export const actions: Actions = {
	/** What to keep track of, and where it starts if they said. */
	setup: async ({ request, locals }) => {
		const form = await request.formData();
		const goal = await goalIn(locals, form);
		const { measure, errors } = parseMeasure(form);
		// Marks of one kind mean nothing as the other.
		if (goal.measure) measure.kind = goal.measure.kind;
		const started = String(form.get('value') ?? '').trim() !== '';
		const { mark, errors: wrong } = parseMarkForm(form, measure.kind, todayISO());
		if (started) Object.assign(errors, wrong);
		if (Object.keys(errors).length) return fail(400, { errors });
		await setMeasure(locals, goal.id, measure);
		if (started) await addMark(locals, goal.id, mark);
	},

	mark: async ({ request, locals }) => {
		const form = await request.formData();
		const goal = await goalIn(locals, form);
		if (!goal.measure) error(400, 'Pick what to keep track of first.');
		const { mark, errors } = parseMarkForm(form, goal.measure.kind, todayISO());
		if (Object.keys(errors).length) return fail(400, { errors });
		await addMark(locals, goal.id, mark);
	},

	unmark: async ({ request, locals }) => {
		const form = await request.formData();
		await removeMark(locals, String(form.get('goalId') ?? ''), String(form.get('mark') ?? ''));
	},

	/** Stop, and the marks go too. */
	stop: async ({ url, locals }) => {
		const id = url.searchParams.get('id') ?? '';
		const goal = (await myGoals(locals)).find((entry) => entry.id === id);
		await setMeasure(locals, id, null);
		redirect(303, goal ? `/goal?year=${goal.year}` : '/goal');
	}
};
