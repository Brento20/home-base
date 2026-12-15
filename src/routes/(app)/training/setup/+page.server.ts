import { fail, redirect } from '@sveltejs/kit';
import { myHevy } from '#lib/features/hevy/hevy.server.js';
import { bodyFromForm, latest } from '#lib/features/training/body.js';
import { cleanProfile } from '#lib/features/training/program.js';
import {
	getProfile,
	logBody,
	myBody,
	planBlock,
	saveProfile
} from '#lib/features/training/training.server.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * Setting up training: one question a screen (goal, days, time, gear, experience, anything to go
 * easy on, and body measurements if they like), then the plan is built and shown for review.
 * Changing answers later builds a new plan the same way.
 */
export const load: PageServerLoad = async ({ locals }) => {
	if (!(await myHevy(locals))) redirect(303, '/profile/preferences/hevy');
	const body = await myBody(locals).catch(() => []);
	const now = latest(body, todayISO());
	return {
		profile: await getProfile(locals),
		body: { weight_kg: now.weight_kg?.value ?? null }
	};
};

export const actions: Actions = {
	build: async ({ request, locals }) => {
		const form = await request.formData();
		const profile = cleanProfile(form);
		if (!profile) return fail(400, { message: 'Pick an answer for each question.' });
		const typed = ['weight_kg', 'fat_percent', 'waist'].some((key) =>
			String(form.get(key) ?? '').trim()
		);
		const body = bodyFromForm(form);
		if (typed && !body)
			return fail(400, { message: 'One of those measurements doesn’t look right.' });
		await saveProfile(locals, profile);
		// Into Hevy for today; a hiccup there doesn't stop the plan.
		if (body)
			await logBody(locals, body).catch((problem) =>
				console.error('[training] body', problem instanceof Error ? problem.message : problem)
			);
		await planBlock(locals);
		redirect(303, '/training/plan');
	}
};
