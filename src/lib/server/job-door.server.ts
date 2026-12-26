import { SUPABASE_SECRET_KEY } from '$app/env/private';

/**
 * The scheduled jobs' door (task reminders, calendar sync, Letterbox's word): the Worker's schedule
 * (tools/add-schedule.mjs) posts with the project's secret key, which nobody else knows.
 */

/** Compares without stopping at the first difference, so timing says nothing about the key. */
function sameSecret(given: string, expected: string) {
	const a = new TextEncoder().encode(given);
	const b = new TextEncoder().encode(expected);
	let difference = a.length ^ b.length;
	for (let index = 0; index < b.length; index++) difference |= (a[index] ?? 0) ^ b[index];
	return difference === 0;
}

/** Did the schedule send this? */
export function fromSchedule(request: Request) {
	const given = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
	return Boolean(SUPABASE_SECRET_KEY) && sameSecret(given, SUPABASE_SECRET_KEY!);
}
