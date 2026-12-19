import { json } from '@sveltejs/kit';
import { firstClash } from '#lib/features/plans/place.js';
import { describePlanTime } from '#lib/features/plans/describe.js';
import { listPlansBetween } from '#lib/features/plans/plans.server.js';
import { addDays, isValidDateISO, isValidTime, zonedToInstant } from '#lib/time.js';
import type { RequestHandler } from './$types';

/**
 * Whether a time in the plan form clashes with another plan (?date&start&end&except, household
 * time). Answers { clash: { title, time } } or { clash: null }. Hidden surprises show as
 * "Surprise", the way they do everywhere else.
 */
export const GET: RequestHandler = async ({ url, locals }) => {
	const date = url.searchParams.get('date') ?? '';
	const start = url.searchParams.get('start') ?? '';
	const end = url.searchParams.get('end') ?? '';
	if (!isValidDateISO(date) || !isValidTime(start)) return json({ clash: null });
	const plans = await listPlansBetween(locals, date, addDays(date, 1));
	const startsAt = zonedToInstant(date, start).getTime();
	const endsAt = isValidTime(end) ? zonedToInstant(date, end).getTime() : null;
	const clash = firstClash(plans, startsAt, endsAt, url.searchParams.get('except'));
	return json({
		clash: clash ? { title: clash.title, time: describePlanTime(clash) } : null
	});
};
