import { error } from '@sveltejs/kit';
import { readNotePhoto } from '#lib/features/notes/note-photos.server.js';
import type { RequestHandler } from './$types';

/**
 * A note's photo, read with the viewer's own session, so row-level security keeps it to the
 * home. Each photo has its own address (a replaced photo is a new one), so the browser can keep
 * it for good, privately.
 */
export const GET: RequestHandler = async ({ params, locals }) => {
	const file = await readNotePhoto(locals, params.id, params.photo);
	if (!file) error(404, 'No photo');
	return new Response(file, {
		headers: {
			'content-type': file.type || 'image/jpeg',
			'cache-control': 'private, max-age=31536000, immutable'
		}
	});
};
