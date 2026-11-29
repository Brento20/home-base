import { redirect } from '@sveltejs/kit';
import { personalGroupId } from '#lib/features/expenses/expenses.server.js';
import type { PageServerLoad } from './$types';

/**
 * "My spending" on the Money tab: your own group of one, made the first time you open it. A page
 * (not an endpoint), so the app's own navigation lands here rather than reading "personal" as a
 * group id.
 */
export const load: PageServerLoad = async ({ locals }) => {
	redirect(303, `/money/${await personalGroupId(locals)}`);
};
