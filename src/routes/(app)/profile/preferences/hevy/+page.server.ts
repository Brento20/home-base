import { fail } from '@sveltejs/kit';
import {
	connectHevy,
	disconnectHevy,
	HEVY_PROBLEMS,
	HevyError,
	hevyReady,
	myExercises,
	myHevy
} from '#lib/features/hevy/hevy.server.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * Preferences › Hevy: connect your own Hevy with its API key (Hevy Pro), refresh the exercise
 * list home base keeps, or disconnect. Only you see your connection; the key is sealed and never
 * shown again, not even to you.
 */
export const load: PageServerLoad = async ({ locals }) => {
	const link = await myHevy(locals);
	return {
		link: link ? { name: link.name, exercises: link.exercises.length, at: link.exercisesAt } : null,
		ready: locals.sampleMode || hevyReady()
	};
};

export const actions: Actions = {
	connect: async ({ request, locals }) => {
		const { message } = await connectHevy(
			locals,
			String((await request.formData()).get('key') ?? '')
		);
		if (message) return fail(400, { connect: { message } });
		return { connected: true };
	},

	refresh: async ({ locals }) => {
		try {
			const exercises = await myExercises(locals, { force: true });
			return { refreshed: exercises.length };
		} catch (problem) {
			if (problem instanceof HevyError)
				return fail(502, { refresh: { message: HEVY_PROBLEMS[problem.problem] } });
			throw problem;
		}
	},

	disconnect: async ({ locals }) => {
		await disconnectHevy(locals);
		return { disconnected: true };
	}
};
