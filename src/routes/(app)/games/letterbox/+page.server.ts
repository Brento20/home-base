import { fail } from '@sveltejs/kit';
import {
	getGame,
	guess,
	letterboxReady,
	playersToday,
	sendChallenge,
	shareResult,
	takeHint
} from '#lib/features/letterbox/letterbox.server.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * Letterbox: today's word, your go at it, and who you know has played. Each guess is checked
 * on the server against a word the phone never has; the answer only comes back once it's over.
 */
export const _read = (async ({ locals }) => {
	if (!letterboxReady(locals)) return { ready: false as const };
	const [game, players] = await Promise.all([getGame(locals), playersToday(locals)]);
	return { ready: true as const, ...game, players };
}) satisfies PageServerLoad;

const PROBLEMS = {
	'too-short': 'Five letters, please.',
	'not-a-word': 'Not in the word list.',
	over: 'That’s today’s done. A new word at 2am.'
} as const;

export const actions: Actions = {
	guess: async ({ request, locals }) => {
		const word = String((await request.formData()).get('word') ?? '');
		const result = await guess(locals, word);
		if ('problem' in result)
			return fail(400, { problem: result.problem, message: PROBLEMS[result.problem] });
		return { guessed: result };
	},

	hint: async ({ request, locals }) => {
		const kind = (await request.formData()).get('kind') === 'clue' ? 'clue' : 'letter';
		const result = await takeHint(locals, kind);
		if ('problem' in result) return fail(400, { message: result.problem });
		return { hinted: result };
	},

	share: async ({ request, locals }) => {
		await shareResult(locals, (await request.formData()).get('shared') === 'yes');
		return { shared: true };
	},

	challenge: async ({ request, locals }) => {
		const form = await request.formData();
		const { message } = await sendChallenge(
			locals,
			String(form.get('friend') ?? ''),
			String(form.get('line') ?? '')
		);
		if (message) return fail(400, { challengeMessage: message });
		return { challenged: String(form.get('friend') ?? '') };
	}
};
