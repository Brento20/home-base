import { fail, redirect } from '@sveltejs/kit';
import { myHevy } from '#lib/features/hevy/hevy.server.js';
import { cleanProfile } from '#lib/features/training/program.js';
import { getProfile, planBlock, saveProfile } from '#lib/features/training/training.server.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * Setting up training: one question a screen (goal, days, time, gear, experience, anything to
 * protect), then the plan is built and shown for review. Changing answers later builds a new plan.
 */
export const load: PageServerLoad = async ({ locals }) => {
	if (!(await myHevy(locals))) redirect(303, '/profile/preferences/hevy');
	return { profile: await getProfile(locals) };
};

export const actions: Actions = {
	build: async ({ request, locals }) => {
		const form = await request.formData();
		const profile = cleanProfile(form);
		if (!profile) return fail(400, { message: 'Pick an answer for each question.' });
		await saveProfile(locals, profile);
		await planBlock(locals);
		redirect(303, '/training/plan');
	}
};
