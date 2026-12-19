import { letterboxReady, letterboxStats } from '#lib/features/letterbox/letterbox.server.js';
import type { PageServerLoad } from './$types';

/** Your Letterbox numbers: played, solved, days in a row, how many tries, this week. */
export const _read = (async ({ locals }) => {
	if (!letterboxReady(locals)) return { ready: false as const };
	return { ready: true as const, ...(await letterboxStats(locals)) };
}) satisfies PageServerLoad;
