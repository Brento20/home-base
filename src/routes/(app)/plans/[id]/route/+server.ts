import { error, json } from '@sveltejs/kit';
import { getPlan } from '#lib/features/plans/plans.server.js';
import { leaveBy } from '#lib/features/plans/place.js';
import { driveMinutes, LEAVE_BY_WITHIN_MS } from '#lib/features/plans/routes.server.js';
import { isUuid } from '#lib/server/db.js';
import type { RequestHandler } from './$types';

/**
 * Leave by, for a plan with a place, on its day: { leaveBy (ISO), minutes, from }, or
 * { leaveBy: null } when it's too far off, already started, or the drive can't be worked out.
 * Asked for after the plan page draws, so a slow answer never holds the page up.
 */
export const GET: RequestHandler = async ({ params, locals, fetch }) => {
	if (!isUuid(params.id) && locals.supabase) error(404, 'No plan');
	const plan = await getPlan(locals, params.id);
	const none = json({ leaveBy: null }, { headers: { 'cache-control': 'private, no-store' } });
	if (!plan.place?.address || plan.allDay || plan.surprise?.hidden) return none;
	const startsAt = new Date(plan.startsAt);
	const ahead = startsAt.getTime() - Date.now();
	if (ahead <= 0 || ahead > LEAVE_BY_WITHIN_MS) return none;
	// Leaving about an hour before is close enough to price the traffic.
	const drive = await driveMinutes(
		locals,
		fetch,
		plan.place,
		new Date(startsAt.getTime() - 3_600_000)
	);
	if (!drive) return none;
	return json(
		{
			leaveBy: leaveBy(startsAt, drive.minutes).toISOString(),
			minutes: drive.minutes,
			from: drive.from
		},
		{ headers: { 'cache-control': 'private, max-age=300' } }
	);
};
