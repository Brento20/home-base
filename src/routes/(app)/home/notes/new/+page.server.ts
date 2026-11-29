import { fail, redirect } from '@sveltejs/kit';
import { photosFromForm, savePhotoPlan } from '#lib/features/notes/note-photos.server.js';
import { createNote, parseNoteForm } from '#lib/features/notes/notes.server.js';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const form = await request.formData();
		const { values, errors, valid } = parseNoteForm(form);
		const { plan, problem } = photosFromForm(form);
		if (!valid || problem) {
			return fail(400, { values, errors: problem ? { ...errors, photos: problem } : errors });
		}

		const id = await createNote(locals, values);
		if (plan?.add.length) await savePhotoPlan(locals, id, plan);
		// A note with photos opens to show them; one without goes back Home as before.
		redirect(303, plan?.add.length ? `/home/notes/${id}/view` : '/home');
	}
};
