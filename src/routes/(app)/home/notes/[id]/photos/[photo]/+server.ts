import { error } from '@sveltejs/kit';
import { readNotePhoto } from '#lib/features/notes/note-photos.server.js';
import { wantsSmall } from '#lib/photo-sizes.js';
import type { RequestHandler } from './$types';

/**
 * A note's photo, read with the viewer's own session, so row-level security keeps it to the
 * home. Each photo has its own address (a replaced photo is a new one), so the browser can keep
 * it for good, privately. `?size=small` sends its small copy (src/lib/photo-sizes.ts), if any.
 */
export const GET: RequestHandler = async ({ params, locals, url }) => {
	const file = await readNotePhoto(locals, params.id, params.photo, wantsSmall(url));
	if (!file) error(404, 'No photo');
	return new Response(file, {
		headers: {
			'content-type': file.type || 'image/jpeg',
			'cache-control': 'private, max-age=31536000, immutable'
		}
	});
};
