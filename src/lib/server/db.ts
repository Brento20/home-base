import { error } from '@sveltejs/kit';

interface Problem {
	code?: string;
	message: string;
}

/**
 * What to tell someone when the database says no. Messages raised by our own database
 * functions (Postgres code P0001, "Too many tries. Wait 15 minutes…") are written for people,
 * so they pass straight through. Anything else (a broken constraint, a network blip) is logged
 * for us and replaced with a plain apology, so table and column names never reach the screen.
 */
/**
 * The database is behind the app: a column or table the code uses isn't there yet (Postgres
 * 42703 / 42P01, PostgREST PGRST204 / PGRST205). It means a migration hasn't been pushed.
 */
export const BEHIND_CODES = ['42703', '42P01', 'PGRST204', 'PGRST205'];

export function friendlyMessage(problem: Problem) {
	if (problem.code === 'P0001') return problem.message;
	console.error('[database]', problem);
	if (problem.code && BEHIND_CODES.includes(problem.code))
		return 'The database needs updating to match the app. Run npm run db:push, then try again.';
	return 'Something went wrong on our side. Try again in a moment.';
}

/**
 * Stops the request with a friendly error page for a database problem. An address with a
 * mangled id in it (Postgres 22P02, not a valid uuid) is a page that doesn't exist, not our fault.
 */
export function dbError(problem: Problem): never {
	if (problem.code === '22P02') error(404, 'That page doesn’t exist.');
	error(500, friendlyMessage(problem));
}

/** A database id (uuid). Checked before an id from an address goes into a filter string. */
export const isUuid = (value: string) =>
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
