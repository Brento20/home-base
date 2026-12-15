import { error, json } from '@sveltejs/kit';
import { checkHealthPost } from '#lib/features/training/health.js';
import { postHealth } from '#lib/features/training/health.server.js';
import type { RequestHandler } from './$types';

/**
 * Where the iPhone Shortcut sends heart rate and energy from Apple Health (Preferences ›
 * Apple Health). No session: the key in the Authorization header is the person's own, made on
 * that page and kept only as a hash. Answers with a count, nothing more.
 */

const MAX_BYTES = 1_000_000;

export const POST: RequestHandler = async ({ request, locals, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	// "Bearer <key>", or the key alone; a doubled "Bearer Bearer" (typing Bearer, then pasting the
	// copied value) still works. The key can ride in the JSON as `key` too.
	const header = (request.headers.get('authorization') ?? '').replace(/^(\s*Bearer\s*)+/i, '');
	const size = Number(request.headers.get('content-length') ?? 0);
	if (size > MAX_BYTES) error(413, 'That’s a lot of readings. Send a few hours at a time.');
	let body: unknown;
	try {
		const text = await request.text();
		if (text.length > MAX_BYTES)
			error(413, 'That’s a lot of readings. Send a few hours at a time.');
		body = JSON.parse(text);
	} catch (problem) {
		if (problem && typeof problem === 'object' && 'status' in problem) throw problem;
		error(400, 'Send the readings as JSON (Get Contents of URL, Request Body: JSON).');
	}
	const fromBody =
		body && typeof body === 'object' && typeof (body as Record<string, unknown>).key === 'string'
			? ((body as Record<string, unknown>).key as string)
			: '';
	const token = (header || fromBody).replace(/[\s"“”']/g, '');
	const { samples, note } = checkHealthPost(body);
	const kept = await postHealth(locals, token, samples, note);
	if (kept === null)
		error(
			401,
			header || fromBody
				? 'That key isn’t right. Make a new one in home base and paste it as the Authorization header.'
				: 'No key came through. Add a header called Authorization with the value from home base.'
		);
	// Shown in the Shortcut's result when run by hand, and on Preferences › Apple Health.
	return json(note ? { received: samples.length, kept, note } : { received: samples.length, kept });
};
