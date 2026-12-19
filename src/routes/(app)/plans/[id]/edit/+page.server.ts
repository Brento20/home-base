import { fail, isHttpError, redirect } from '@sveltejs/kit';
import {
	deletePlan,
	getPlan,
	parsePlanForm,
	planToFormValues,
	updatePlan
} from '#lib/features/plans/plans.server.js';
import { removePlanPhoto, savePlanPhoto } from '#lib/features/plans/plan-photos.server.js';
import { canLookUp } from '#lib/features/plans/place-lookup.server.js';
import { photoFromForm } from '#lib/features/recipes/recipe-photos.server.js';
import type { Actions, PageServerLoad } from './$types';

export const _read = (async ({ locals, params }) => {
	const plan = await getPlan(locals, params.id);
	// Another home's plan, or a repeating calendar event (changed in Calendar): not here.
	if (plan.invitedBy || plan.calendar?.repeats) redirect(303, `/plans/${plan.id}`);
	// A surprise someone else is planning for you: nothing to edit (and nothing to see).
	if (plan.surprise?.hidden && !plan.surprise.mine) redirect(303, `/plans/${plan.id}`);
	return { plan, values: planToFormValues(plan), lookUp: canLookUp(locals) };
}) satisfies PageServerLoad;

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const form = await request.formData();
		const { input, errors, values, valid } = parsePlanForm(form);
		const { photo, problem } = photoFromForm(form);
		if (problem) errors.photo = problem;
		if (!valid || !input || problem) return fail(400, { values, errors });

		const before = await getPlan(locals, params.id);
		await updatePlan(locals, params.id, input, before);
		if (photo) {
			// The rest is saved; a photo that won't go says why under it, to try again.
			const photoProblem = await savePlanPhoto(locals, params.id, photo).then(
				() => null,
				(reason: unknown) =>
					isHttpError(reason) ? reason.body.message : 'That photo didn’t upload. Try again.'
			);
			if (photoProblem) return fail(400, { values, errors: { ...errors, photo: photoProblem } });
		} else if (form.get('removePhoto') === '1') await removePlanPhoto(locals, params.id);
		redirect(303, `/plans/${params.id}`);
	},

	delete: async ({ locals, params }) => {
		await deletePlan(locals, params.id);
		redirect(303, '/plans');
	}
};
