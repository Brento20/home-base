import { error, json } from '@sveltejs/kit';
import { runCalendarJob } from '#lib/features/calendar/calendar.server.js';
import { fromSchedule } from '#lib/server/job-door.server.js';
import type { RequestHandler } from './$types';

/**
 * The calendar sync job's door: the Worker's schedule (tools/add-schedule.mjs, every 5 minutes)
 * posts here with the project's secret key, and a run sends what changed in home base to iCloud,
 * then brings the most overdue calendars up to date. Nobody else knows the key, so nobody else can start a run. The answer is counts only.
 */
export const POST: RequestHandler = async ({ request }) => {
	if (!fromSchedule(request)) error(404, 'Not found');
	return json(await runCalendarJob());
};
