import { error } from '@sveltejs/kit';
import { getPostcardPhoto } from '#lib/features/friends/postcards.server.js';
import { wantsSmall } from '#lib/photo-sizes.js';
import type { RequestHandler } from './$types';

/**
 * A postcard's photo, read with the viewer's own session, so row-level security decides who can
 * see it: the home it was sent to and the person who sent it. It never changes, so the browser
 * (and the service worker) can keep it. `?size=small` sends its small copy
 * (src/lib/photo-sizes.ts), when it has one.
 */
export const GET: RequestHandler = async ({ params, locals, url }) => {
	const file = await getPostcardPhoto(locals, params.id, wantsSmall(url));
	if (!file) error(404, 'No photo');
	return new Response(file, {
		headers: {
			'content-type': file.type || 'image/jpeg',
			'cache-control': 'private, max-age=31536000, immutable'
		}
	});
};
