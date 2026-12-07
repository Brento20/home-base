import { error, json } from '@sveltejs/kit';
import { SUPABASE_SECRET_KEY } from '$app/env/private';
import { runCalendarJob } from '#lib/features/calendar/calendar.server.js';
import type { RequestHandler } from './$types';

/**
 * The calendar sync job's door: the Worker's schedule (tools/add-schedule.mjs, every 5 minutes)
 * posts here with the project's secret key, and a run sends what changed in home base to iCloud,
 * then brings the most overdue calendars up to date. Nobody else knows the key, so nobody else can start a run. The answer is counts only.
 */

/** Compares without stopping at the first difference, so timing says nothing about the key. */
function sameSecret(given: string, expected: string) {
	const a = new TextEncoder().encode(given);
	const b = new TextEncoder().encode(expected);
	let difference = a.length ^ b.length;
	for (let index = 0; index < b.length; index++) difference |= (a[index] ?? 0) ^ b[index];
	return difference === 0;
}

export const POST: RequestHandler = async ({ request }) => {
	const given = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
	if (!SUPABASE_SECRET_KEY || !sameSecret(given, SUPABASE_SECRET_KEY)) error(404, 'Not found');
	return json(await runCalendarJob());
};
