import { fail, redirect } from '@sveltejs/kit';
import { createList, parseListName } from '#lib/features/lists/lists.server.js';
import type { Actions } from './$types';

export const actions: Actions = {
	create: async ({ request, locals }) => {
		const { name, errors, valid } = parseListName(await request.formData());
		if (!valid) return fail(400, { name, errors });

		const id = await createList(locals, name);
		redirect(303, `/lists/${id}`);
	}
};
