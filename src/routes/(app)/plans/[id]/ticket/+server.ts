import { error } from '@sveltejs/kit';
import { readPlanPhoto } from '#lib/features/plans/plan-photos.server.js';
import { isUuid } from '#lib/server/db.js';
import type { RequestHandler } from './$types';

/**
 * A plan's ticket, read with the viewer's own session (whoever can see the plan; a surprise's,
 * only its planner until the reveal). A new ticket is a new address (?v=), so it keeps for good,
 * and it's there at the door with no signal once it's been opened.
 */
export const GET: RequestHandler = async ({ params, locals }) => {
	if (!isUuid(params.id)) error(404, 'No ticket');
	const file = await readPlanPhoto(locals, params.id, false, 'ticket');
	if (!file) error(404, 'No ticket');
	return new Response(file, {
		headers: {
			'content-type': file.type || 'image/jpeg',
			'cache-control': 'private, max-age=31536000, immutable'
		}
	});
};
