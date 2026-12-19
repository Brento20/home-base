import { fail, redirect } from '@sveltejs/kit';
import { getPost } from '#lib/features/feed/feed.server.js';
import { draftFromPost } from '#lib/features/feed/plan-draft.js';
import { createPlan, parsePlanForm } from '#lib/features/plans/plans.server.js';
import { savePlanPhoto } from '#lib/features/plans/plan-photos.server.js';
import { photoFromForm } from '#lib/features/recipes/recipe-photos.server.js';
import { readPlan } from '#lib/features/plans/quick.server.js';
import { aiConfigured, imageBlock } from '#lib/server/ai.js';
import { isValidDateISO, todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

export const _read = (async ({ url, locals }) => {
	const requested = url.searchParams.get('date') ?? '';
	const date = isValidDateISO(requested) ? requested : todayISO();
	// "Plan" on Today's add bar: what was typed there, as said.
	const text = (url.searchParams.get('text') ?? '').trim().slice(0, 300);

	// "Create event" on a feed post: start from the post, and keep the link when it's saved.
	const postId = url.searchParams.get('post');
	if (!postId) return { date, text, fromPost: null };
	const post = await getPost(locals, postId);
	return { date, text: '', fromPost: { id: post.id, ...draftFromPost(post.body) } };
}) satisfies PageServerLoad;

export const actions: Actions = {
	create: async ({ request, locals }) => {
		const form = await request.formData();
		const { input, errors, values, valid } = parsePlanForm(form);
		const postId = String(form.get('postId') ?? '') || null;
		const { photo, problem } = photoFromForm(form);
		if (problem) errors.photo = problem;
		if (!valid || !input || problem) return fail(400, { values, errors, postId });

		// Checks the post is still there and in this home before linking to it.
		if (postId) await getPost(locals, postId);
		const id = await createPlan(locals, input, postId);
		if (photo) await savePlanPhoto(locals, id, photo);
		redirect(303, `/plans/${id}`);
	},

	/** "Describe it": fills the form from a sentence or a screenshot, or says to fill it in by hand. */
	describe: async ({ request }) => {
		const form = await request.formData();
		const text = String(form.get('text') ?? '')
			.trim()
			.slice(0, 300);
		const postId = String(form.get('postId') ?? '') || null;
		const screenshot = await imageBlock(form.get('photo'));
		if (!aiConfigured || (!text && !screenshot)) return { assist: 'failed' as const, postId };
		const values = await readPlan(text, todayISO(), screenshot);
		if (!values) return { assist: 'failed' as const, postId };
		return { assist: 'filled' as const, values, postId };
	}
};
