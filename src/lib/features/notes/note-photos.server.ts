import { error } from '@sveltejs/kit';
import { getHouseholdId } from '#lib/features/household/household.server.js';
import { photoExtension, photoProblem, toBase64 } from '#lib/features/feed/photo-rules.js';
import { dbError } from '#lib/server/db.js';
import { sampleNotePhotos } from '#lib/server/sample-data.js';
import type { NotePhoto } from '#lib/types.js';
import { downloadPhoto, pairSmall, uploadSmall, withSmall } from '#lib/server/photo-files.js';

/**
 * Named photos on a home note (public.home_note_photos): each smart light's QR code, the router
 * sticker. Files live in the private note-photos bucket as <household id>/<file id>.jpg and are
 * served by routes/(app)/home/notes/[id]/photos/[photo] with the viewer's own session, so only
 * the home can load them. A photo's id is its address, and a new photo is a new row, so the
 * browser can keep each one for good. Sample mode keeps them in memory as data URLs.
 */

const BUCKET = 'note-photos';
export const NOTE_PHOTOS_MAX = 12;
export const NOTE_PHOTO_NAME_MAX = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const photoUrl = (noteId: string, photoId: string) => `/home/notes/${noteId}/photos/${photoId}`;

interface PhotoRow {
	id: string;
	note_id: string;
	name: string;
	photo_path: string;
	position: number;
}

/** How many photos each of the home's notes has, for the cards (which never show them). */
export async function countNotePhotos(locals: App.Locals): Promise<Map<string, number>> {
	const counts = new Map<string, number>();
	const { supabase } = locals;
	if (!supabase) {
		for (const [noteId, photos] of sampleNotePhotos) counts.set(noteId, photos.length);
		return counts;
	}
	const { data, error: readError } = await supabase.from('home_note_photos').select('note_id');
	// Deployed before the database was updated: no photos yet, rather than no Home.
	if (readError?.code === '42P01' || readError?.code === 'PGRST205') return counts;
	if (readError) dbError(readError);
	for (const row of data ?? []) {
		const id = row.note_id as string;
		counts.set(id, (counts.get(id) ?? 0) + 1);
	}
	return counts;
}

/** A note's photos, in order. */
export async function listNotePhotos(locals: App.Locals, noteId: string): Promise<NotePhoto[]> {
	const { supabase } = locals;
	if (!supabase) return (sampleNotePhotos.get(noteId) ?? []).map((photo) => ({ ...photo }));
	if (!UUID.test(noteId)) return [];
	const { data, error: readError } = await supabase
		.from('home_note_photos')
		.select('id, note_id, name, photo_path, position')
		.eq('note_id', noteId)
		.order('position')
		.order('added_at');
	if (readError?.code === '42P01' || readError?.code === 'PGRST205') return [];
	if (readError) dbError(readError);
	return ((data ?? []) as PhotoRow[]).map((row) => ({
		id: row.id,
		name: row.name,
		url: photoUrl(noteId, row.id)
	}));
}

/** The file itself, for the photo route: only for people in the home; `small` for its small copy. */
export async function readNotePhoto(
	locals: App.Locals,
	noteId: string,
	photoId: string,
	small = false
) {
	const { supabase } = locals;
	if (!supabase || !UUID.test(noteId) || !UUID.test(photoId)) return null;
	const { data } = await supabase
		.from('home_note_photos')
		.select('photo_path')
		.eq('id', photoId)
		.eq('note_id', noteId)
		.maybeSingle();
	if (!data) return null;
	return downloadPhoto(supabase.storage.from(BUCKET), data.photo_path, small);
}

/**
 * The photos as the form sends them: `photos` is a list in order, each an existing photo's id or
 * a new file's number (`photo_file_<n>`), with a name. Null when the form didn't send the list
 * (no script ran), so a save without it leaves the photos alone.
 */
export interface PhotoPlan {
	keep: { id: string; name: string; position: number }[];
	add: { file: File; name: string; position: number }[];
}

export function photosFromForm(form: FormData): { plan: PhotoPlan | null; problem: string | null } {
	const raw = form.get('photos');
	if (typeof raw !== 'string') return { plan: null, problem: null };
	let list: unknown;
	try {
		list = JSON.parse(raw);
	} catch {
		return { plan: null, problem: 'Those photos didn’t come through. Try again.' };
	}
	if (!Array.isArray(list)) return { plan: null, problem: 'Those photos didn’t come through.' };
	if (list.length > NOTE_PHOTOS_MAX)
		return { plan: null, problem: `Up to ${NOTE_PHOTOS_MAX} photos on a note.` };

	const plan: PhotoPlan = { keep: [], add: [] };
	for (const [position, entry] of list.entries()) {
		const item = (entry ?? {}) as { id?: unknown; file?: unknown; name?: unknown };
		const name = typeof item.name === 'string' ? item.name.trim() : '';
		if (name.length > NOTE_PHOTO_NAME_MAX)
			return { plan: null, problem: `Keep photo names under ${NOTE_PHOTO_NAME_MAX} characters.` };
		if (typeof item.id === 'string' && (UUID.test(item.id) || item.id.startsWith('sample-'))) {
			plan.keep.push({ id: item.id, name, position });
		} else if (typeof item.file === 'number' && Number.isInteger(item.file)) {
			const file = form.get(`photo_file_${item.file}`);
			if (!(file instanceof File) || file.size === 0)
				return { plan: null, problem: 'A photo didn’t come through. Try adding it again.' };
			const problem = photoProblem(file);
			if (problem) return { plan: null, problem };
			pairSmall(form, file, `photo_file_${item.file}`);
			plan.add.push({ file, name, position });
		}
	}
	return { plan, problem: null };
}

/**
 * Makes a note's photos match the plan: renames and reorders the ones kept, uploads the new ones,
 * and removes any left out (files and all). New files go up first, so a failed upload leaves the
 * note as it was.
 */
export async function savePhotoPlan(locals: App.Locals, noteId: string, plan: PhotoPlan) {
	const { supabase } = locals;
	if (!supabase) {
		const before = sampleNotePhotos.get(noteId) ?? [];
		const kept = plan.keep
			.map((item) => {
				const photo = before.find((existing) => existing.id === item.id);
				return photo ? { photo: { ...photo, name: item.name }, position: item.position } : null;
			})
			.filter((item) => item !== null);
		const added = await Promise.all(
			plan.add.map(async (item) => ({
				photo: {
					id: `sample-photo-${crypto.randomUUID()}`,
					name: item.name,
					url: `data:${item.file.type};base64,${toBase64(new Uint8Array(await item.file.arrayBuffer()))}`
				},
				position: item.position
			}))
		);
		sampleNotePhotos.set(
			noteId,
			[...kept, ...added].sort((a, b) => a.position - b.position).map((item) => item.photo)
		);
		return;
	}

	const householdId = await getHouseholdId(locals);
	const { data: existing, error: readError } = await supabase
		.from('home_note_photos')
		.select('id, photo_path')
		.eq('note_id', noteId);
	if (readError) dbError(readError);
	const before = (existing ?? []) as { id: string; photo_path: string }[];

	// New files first.
	const uploaded: { path: string; name: string; position: number }[] = [];
	for (const item of plan.add) {
		const path = `${householdId}/${crypto.randomUUID()}.${photoExtension(item.file.type)}`;
		const { error: uploadError } = await supabase.storage
			.from(BUCKET)
			.upload(path, item.file, { contentType: item.file.type, upsert: false });
		if (uploadError) {
			console.error('[note photos] upload', uploadError);
			if (uploaded.length)
				await supabase.storage.from(BUCKET).remove(withSmall(uploaded.map((u) => u.path)));
			error(500, 'A photo didn’t upload. Try again.');
		}
		uploaded.push({ path, name: item.name, position: item.position });
		await uploadSmall(supabase.storage.from(BUCKET), path, item.file);
	}
	if (uploaded.length) {
		const { error: insertError } = await supabase.from('home_note_photos').insert(
			uploaded.map((item) => ({
				note_id: noteId,
				household_id: householdId,
				name: item.name,
				photo_path: item.path,
				position: item.position
			}))
		);
		if (insertError) {
			await supabase.storage.from(BUCKET).remove(withSmall(uploaded.map((u) => u.path)));
			dbError(insertError);
		}
	}

	// Names and order for the ones kept.
	const keptIds = new Set(plan.keep.map((item) => item.id));
	await Promise.all(
		plan.keep
			.filter((item) => before.some((photo) => photo.id === item.id))
			.map(async (item) => {
				const { error: updateError } = await supabase
					.from('home_note_photos')
					.update({ name: item.name, position: item.position })
					.eq('id', item.id)
					.eq('note_id', noteId);
				if (updateError) dbError(updateError);
			})
	);

	// The ones left out, rows then files.
	const gone = before.filter((photo) => !keptIds.has(photo.id));
	if (gone.length) {
		const { error: deleteError } = await supabase
			.from('home_note_photos')
			.delete()
			.in(
				'id',
				gone.map((photo) => photo.id)
			);
		if (deleteError) dbError(deleteError);
		await supabase.storage.from(BUCKET).remove(withSmall(gone.map((photo) => photo.photo_path)));
	}
}

/** Before a note is deleted: its files (the rows go with the note). */
export async function removeNotePhotoFiles(locals: App.Locals, noteId: string) {
	const { supabase } = locals;
	if (!supabase) {
		sampleNotePhotos.delete(noteId);
		return;
	}
	const { data } = await supabase
		.from('home_note_photos')
		.select('photo_path')
		.eq('note_id', noteId);
	const paths = (data ?? []).map((row) => row.photo_path as string);
	if (paths.length) await supabase.storage.from(BUCKET).remove(withSmall(paths));
}
