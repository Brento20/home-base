import { fail, redirect } from '@sveltejs/kit';
import {
	canDeleteAccounts,
	deleteAccount,
	deletionFacts
} from '#lib/features/account/delete-account.server.js';
import { deletionWords } from '#lib/features/account/delete-account.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	words: deletionWords(await deletionFacts(locals)),
	ready: canDeleteAccounts(locals),
	hasHome: locals.householdId !== null,
	sampleMode: locals.sampleMode
});

/** What this phone was remembering for them. Its light or dark look can stay. */
const KEPT = ['hb-theme'];

export const actions: Actions = {
	default: async ({ request, locals, cookies }) => {
		const password = String((await request.formData()).get('password') ?? '');
		const { message } = await deleteAccount(locals, password);
		if (message) return fail(400, { message });
		if (!locals.sampleMode)
			for (const { name } of cookies.getAll())
				if (/^(hb[-_]|plans-view$)/.test(name) && !KEPT.includes(name))
					cookies.delete(name, { path: '/' });
		redirect(303, '/welcome?deleted');
	}
};
