import { redirect } from '@sveltejs/kit';
import { personalGroupId } from '#lib/features/expenses/expenses.server.js';
import type { RequestHandler } from './$types';

/** "My spending" on the Money tab: your own group of one, made the first time you open it. */
export const GET: RequestHandler = async ({ locals }) => {
	redirect(303, `/money/${await personalGroupId(locals)}`);
};
