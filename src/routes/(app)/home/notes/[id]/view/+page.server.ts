import { listNotePhotos } from '#lib/features/notes/note-photos.server.js';
import { getNote } from '#lib/features/notes/notes.server.js';
import type { PageServerLoad } from './$types';

/** A note opened: its words and each of its photos with its name. */
export const _read = (async ({ locals, params }) => {
	const [note, photos] = await Promise.all([
		getNote(locals, params.id),
		listNotePhotos(locals, params.id)
	]);
	return { note, photos };
}) satisfies PageServerLoad;
