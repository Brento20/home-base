import { error } from '@sveltejs/kit';
import { readPlanPhoto } from '#lib/features/plans/plan-photos.server.js';
import { wantsSmall } from '#lib/photo-sizes.js';
import { isUuid } from '#lib/server/db.js';
import type { RequestHandler } from './$types';

/**
 * A plan's photo, read with the viewer's own session, so only people who can see the plan get
 * it (and a surprise's, only its planner until the reveal). A new photo is a new address (?v=),
 * so the browser can keep each one for good. `?size=small` sends its small copy.
 */
export const GET: RequestHandler = async ({ params, locals, url }) => {
	if (!isUuid(params.id)) error(404, 'No photo');
	const file = await readPlanPhoto(locals, params.id, wantsSmall(url));
	if (!file) error(404, 'No photo');
	return new Response(file, {
		headers: {
			'content-type': file.type || 'image/jpeg',
			'cache-control': 'private, max-age=31536000, immutable'
		}
	});
};
