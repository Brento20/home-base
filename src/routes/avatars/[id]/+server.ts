import { error } from '@sveltejs/kit';
import { wantsSmall } from '#lib/photo-sizes.js';
import { downloadPhoto } from '#lib/server/photo-files.js';
import type { RequestHandler } from './$types';

/**
 * Someone's profile photo, read with the signed-in person's own session, so row-level security
 * decides who can see it: yourself, the people in your home and your friends. The ?v= in the
 * URL changes with every new photo, so the browser can keep each one for a day. `?size=small`
 * sends its small copy (src/lib/photo-sizes.ts), or the photo itself when it has none.
 */
export const GET: RequestHandler = async ({ params, locals, url }) => {
	const { supabase } = locals;
	if (!supabase) error(404, 'No photo');

	// Friends can't read each other's profile rows, so the path comes from a function that
	// answers for yourself, your home and your friends.
	const { data: path } = await supabase.rpc('visible_avatar_path', { person: params.id });
	if (typeof path !== 'string' || !path) error(404, 'No photo');

	const file = await downloadPhoto(supabase.storage.from('avatars'), path, wantsSmall(url));
	if (!file) error(404, 'No photo');

	return new Response(file, {
		headers: {
			'content-type': file.type || 'image/jpeg',
			'cache-control': 'private, max-age=86400'
		}
	});
};
