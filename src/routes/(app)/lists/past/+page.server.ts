import { listPastLists } from '#lib/features/lists/lists.server.js';
import { todayISO } from '#lib/time.js';
import type { PageServerLoad } from './$types';

export const _read = (async ({ locals }) => {
	return { lists: await listPastLists(locals), today: todayISO() };
}) satisfies PageServerLoad;
