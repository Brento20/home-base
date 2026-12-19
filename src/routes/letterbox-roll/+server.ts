import { error, json } from '@sveltejs/kit';
import { rollLetterbox } from '#lib/features/letterbox/letterbox.server.js';
import { fromSchedule } from '#lib/server/job-door.server.js';
import type { RequestHandler } from './$types';

/**
 * Letterbox's daily word: the Worker's schedule posts here every 5 minutes (with the secret key)
 * and the first run after 2am Sydney time sets the new word and its clue. Every other run finds
 * the day already set. The answer says which day and number, never the word.
 */
export const POST: RequestHandler = async ({ request }) => {
	if (!fromSchedule(request)) error(404, 'Not found');
	return json(await rollLetterbox());
};
