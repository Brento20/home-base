import { page } from '#lib/ui/screen.js';
import type { _read } from './+page.server.js';
import type { PageLoad } from './$types';

// From the phone's copy when it has one (src/lib/data; the loader is `_read` beside this).
export const load = ((event) =>
	page<Awaited<ReturnType<typeof _read>>>(event, 'binChickenChallenge')) satisfies PageLoad;
