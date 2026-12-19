import { page } from '#lib/ui/screen.js';
import type { _read } from './+page.server.js';
import type { PageLoad } from './$types';

export const load = ((event) =>
	page<Awaited<ReturnType<typeof _read>>>(event, 'letterboxStats')) satisfies PageLoad;
