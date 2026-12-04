import { error } from '@sveltejs/kit';
import { readRecipePhoto } from '#lib/features/recipes/recipe-photos.server.js';
import { wantsSmall } from '#lib/photo-sizes.js';
import type { RequestHandler } from './$types';

/**
 * A recipe's photo, read with the viewer's own session, so row-level security keeps it to the
 * home. A new photo gets a new address (?v=), so the browser can keep each one for good.
 * `?size=small` sends its small copy (src/lib/photo-sizes.ts), when it has one.
 */
export const GET: RequestHandler = async ({ params, locals, url }) => {
	const file = await readRecipePhoto(locals, params.id, wantsSmall(url));
	if (!file) error(404, 'No photo');
	return new Response(file, {
		headers: {
			'content-type': file.type || 'image/jpeg',
			'cache-control': 'private, max-age=31536000, immutable'
		}
	});
};
