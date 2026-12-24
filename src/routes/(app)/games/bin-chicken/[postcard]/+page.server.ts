import { redirect } from '@sveltejs/kit';
import { challengeOn, picnicDay } from '#lib/features/binchicken/binchicken.server.js';
import type { PageServerLoad } from './$types';

/** A friend's picnic, from the challenge postcard they sent: the same day, place and food. */
export const _read = (async ({ locals, params }) => {
	const [challenge, day] = await Promise.all([
		challengeOn(locals, params.postcard),
		picnicDay(locals)
	]);
	// Your own postcard: that was your picnic.
	if (!challenge) redirect(303, '/games/bin-chicken');
	return { challenge, day };
}) satisfies PageServerLoad;
