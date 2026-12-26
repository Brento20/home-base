import { error, json } from '@sveltejs/kit';
import { sendDueReminders } from '#lib/features/tasks/reminders.server.js';
import { fromSchedule } from '#lib/server/job-door.server.js';
import type { RequestHandler } from './$types';

/**
 * Task reminders' door: the Worker's schedule (tools/add-schedule.mjs, every 5 minutes) posts
 * here with the project's secret key, and a run sends the reminders whose time has come. The
 * answer is a count only.
 */
export const POST: RequestHandler = async ({ request }) => {
	if (!fromSchedule(request)) error(404, 'Not found');
	return json(await sendDueReminders());
};
