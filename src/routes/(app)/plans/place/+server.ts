import { error, json } from '@sveltejs/kit';
import { canLookUp, lookupPlace } from '#lib/features/plans/place-lookup.server.js';
import { PLAN_LOCATION_MAX } from '#lib/features/plans/plan-input.js';
import type { RequestHandler } from './$types';

/**
 * Looks a plan's place up online, for the plan form (POST { query }: the venue's name and
 * suburb, as typed or read). Answers { place } (null when it can't be found).
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	if (!canLookUp(locals)) error(404, 'Looking places up isn’t on here');
	const body = (await request.json().catch(() => null)) as { query?: unknown } | null;
	const query = String(body?.query ?? '').slice(0, PLAN_LOCATION_MAX);
	if (query.trim().length < 3) error(400, 'Say where first');
	return json({ place: await lookupPlace(locals, query) });
};
