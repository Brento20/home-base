import { error } from '@sveltejs/kit';
import * as devalue from 'devalue';
import { SCREENS, type ScreenName } from '#lib/screens/index.server.js';
import type { RequestHandler } from './$types';

/**
 * A tab's data on its own, without the page around it (src/lib/ui/screen.ts). The tabs load
 * this from their +page.ts, so moving to a tab the phone has seen never waits on the server.
 * Sent with devalue, as SvelteKit sends page data, so dates and undefined survive.
 */
export const GET: RequestHandler = async (event) => {
	const name = event.params.name;
	if (!Object.hasOwn(SCREENS, name)) error(404, 'No such screen');
	const data = await SCREENS[name as ScreenName](event);
	return new Response(devalue.stringify(data), {
		headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' }
	});
};
