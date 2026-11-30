import { fail, redirect } from '@sveltejs/kit';
import {
	listNotePhotos,
	photosFromForm,
	savePhotoPlan
} from '#lib/features/notes/note-photos.server.js';
import {
	deleteNote,
	getNote,
	parseNoteForm,
	updateNote
} from '#lib/features/notes/notes.server.js';
import type { Actions, PageServerLoad } from './$types';

/** Editing a note: its words, whether it's hidden, and its photos. */
export const _read = (async ({ locals, params }) => {
	const [note, photos] = await Promise.all([
		getNote(locals, params.id),
		listNotePhotos(locals, params.id)
	]);
	return { note, photos };
}) satisfies PageServerLoad;

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const form = await request.formData();
		const { values, errors, valid } = parseNoteForm(form);
		const { plan, problem } = photosFromForm(form);
		if (!valid || problem) {
			return fail(400, { values, errors: problem ? { ...errors, photos: problem } : errors });
		}

		await updateNote(locals, params.id, values);
		if (plan) await savePhotoPlan(locals, params.id, plan);
		const hasPhotos = plan ? plan.keep.length + plan.add.length > 0 : false;
		redirect(303, hasPhotos ? `/home/notes/${params.id}/view` : '/home');
	},

	delete: async ({ locals, params }) => {
		await deleteNote(locals, params.id);
		redirect(303, '/home');
	}
};
