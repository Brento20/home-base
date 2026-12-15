import { fail, redirect } from '@sveltejs/kit';
import { askFromForm, buildWorkout } from '#lib/features/hevy/builder.server.js';
import { myExercises, myHevy } from '#lib/features/hevy/hevy.server.js';
import { cleanWorkout } from '#lib/features/hevy/workout.js';
import { createWorkout, dueFromForm } from '#lib/features/hevy/workouts.server.js';
import { aiConfigured } from '#lib/server/ai.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * New workout: the builder (describe it, pick time, gear and goal, and whether to look at your
 * Hevy history) above the editor, which works by hand too. Saving adds it to your tasks; sending
 * it to Hevy is on the workout's own page. Needs Hevy connected: the exercises are Hevy's.
 * Personal, so it loads from the server each time rather than from the phone's copy.
 */
export const load: PageServerLoad = async ({ locals, url }) => {
	const link = await myHevy(locals);
	return {
		connected: Boolean(link),
		catalog: link ? await myExercises(locals) : [],
		text: (url.searchParams.get('text') ?? '').trim().slice(0, 300)
	};
};

export const actions: Actions = {
	/** The AI builder: a draft for the editor, or a failure that leaves the editor to you. */
	build: async ({ request, locals }) => {
		const ask = askFromForm(await request.formData());
		if (!aiConfigured) return { assist: 'failed' as const, ask };
		const draft = await buildWorkout(locals, ask);
		if (!draft) return { assist: 'failed' as const, ask };
		return { assist: 'filled' as const, ask, draft };
	},

	create: async ({ request, locals }) => {
		const form = await request.formData();
		const catalog = await myExercises(locals);
		const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
		let raw: unknown = null;
		try {
			raw = JSON.parse(String(form.get('workout') ?? 'null'));
		} catch {
			raw = null;
		}
		const workout = cleanWorkout(raw, byId);
		const dueOn = dueFromForm(form);
		const due = String(form.get('due') ?? 'today');
		const dueDate = String(form.get('dueDate') ?? '');
		if (!workout || dueOn === undefined)
			return fail(400, {
				kept: raw,
				due,
				dueDate,
				error: !workout
					? (raw as { title?: string } | null)?.title?.trim()
						? 'Add at least one exercise.'
						: 'Give the session a name, and add an exercise or two.'
					: 'That date doesn’t look right.'
			});
		const id = await createWorkout(locals, workout, dueOn);
		redirect(303, `/workout/${id}`);
	}
};
