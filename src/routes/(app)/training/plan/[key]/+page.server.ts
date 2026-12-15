import { error, fail, redirect } from '@sveltejs/kit';
import { HEVY_PROBLEMS, HevyError, myExercises } from '#lib/features/hevy/hevy.server.js';
import { cleanWorkout } from '#lib/features/hevy/workout.js';
import { myBlocks, saveSession } from '#lib/features/training/training.server.js';
import type { Actions, PageServerLoad } from './$types';

/** Changing one session of the plan: the same editor as any workout. A running block's routine follows. */
export const load: PageServerLoad = async ({ locals, params }) => {
	const { active, draft } = await myBlocks(locals);
	const block = draft ?? active;
	const session = block?.plan.sessions.find((entry) => entry.key === params.key);
	if (!block || !session) error(404, 'That session isn’t in the plan.');
	return { session, catalog: await myExercises(locals), running: !draft };
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const form = await request.formData();
		const catalog = await myExercises(locals);
		let raw: unknown = null;
		try {
			raw = JSON.parse(String(form.get('workout') ?? 'null'));
		} catch {
			raw = null;
		}
		const workout = cleanWorkout(raw, new Map(catalog.map((exercise) => [exercise.id, exercise])));
		if (!workout)
			return fail(400, { kept: raw, error: 'Give it a name and at least one exercise.' });
		const { draft } = await myBlocks(locals);
		try {
			await saveSession(locals, draft ? 'draft' : 'active', params.key, workout);
		} catch (problem) {
			if (problem instanceof HevyError)
				return fail(502, { kept: raw, error: HEVY_PROBLEMS[problem.problem] });
			throw problem;
		}
		redirect(303, '/training/plan');
	}
};
