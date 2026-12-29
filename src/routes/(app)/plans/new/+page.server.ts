import { fail, isHttpError, redirect } from '@sveltejs/kit';
import { getPost } from '#lib/features/feed/feed.server.js';
import { draftFromPost } from '#lib/features/feed/plan-draft.js';
import { createPlan, deletePlan, parsePlanForm } from '#lib/features/plans/plans.server.js';
import { savePlanPhoto } from '#lib/features/plans/plan-photos.server.js';
import { saveFromInvite, withInviteNotes } from '#lib/features/plans/invite.server.js';
import { canLookUp } from '#lib/features/plans/place-lookup.server.js';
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
	// Places are looked up online from the form (AI on, or sample mode).
	const lookUp = canLookUp(locals);
	if (!postId) return { date, text, fromPost: null, lookUp };
	const post = await getPost(locals, postId);
	return { date, text: '', fromPost: { id: post.id, ...draftFromPost(post.body) }, lookUp };
}) satisfies PageServerLoad;

export const actions: Actions = {
	create: async ({ request, locals, url }) => {
		const form = await request.formData();
		const { input, errors, values, valid } = parsePlanForm(form);
		const postId = String(form.get('postId') ?? '') || null;
		const { photo, problem } = photoFromForm(form);
		if (problem) errors.photo = problem;
		if (!valid || !input || problem) return fail(400, { values, errors, postId });

		// Checks the post is still there and in this home before linking to it.
		if (postId) await getPost(locals, postId);
		const plan = withInviteNotes(input, form);
		const id = await createPlan(locals, plan, postId);
		// A photo that won't save takes the plan back out, so trying again doesn't make two, and
		// says why under the photo, with everything typed still there.
		if (photo) {
			const photoProblem = await savePlanPhoto(locals, id, photo).then(
				() => null,
				(reason: unknown) =>
					isHttpError(reason) ? reason.body.message : 'That photo didn’t upload. Try again.'
			);
			if (photoProblem) {
				await deletePlan(locals, id);
				return fail(400, { values, errors: { ...errors, photo: photoProblem }, postId });
			}
		}
		await saveFromInvite(locals, id, plan, form);
		// From a goal, it's back to the goal, which links to the plan.
		redirect(303, url.searchParams.get('from') === 'goal' ? `/goal?plan=${id}` : `/plans/${id}`);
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
		const read = await readPlan(text, todayISO(), screenshot);
		if (!read) return { assist: 'failed' as const, postId };
		// A ticket's screenshot comes back with it, for the form to keep if you'd like.
		const source = screenshot?.type === 'image' ? screenshot.source : null;
		const ticket =
			read.extras.isTicket && source && 'data' in source
				? `data:${source.media_type};base64,${source.data}`
				: null;
		return {
			assist: 'filled' as const,
			values: read.values,
			read: { extras: read.extras, more: read.more, lookup: read.lookup, source: read.source },
			photo: read.photo,
			ticket,
			postId
		};
	}
};
