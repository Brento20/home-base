import { page } from '#lib/ui/screen.js';
import type { _read } from './+layout.server.js';
import type { LayoutLoad } from './$types';

// From the phone's copy when it has one (src/lib/data; the loader is `_read` beside this).
export const load = ((event) =>
	page<Awaited<ReturnType<typeof _read>>>(event, 'groupLayout')) satisfies LayoutLoad;
