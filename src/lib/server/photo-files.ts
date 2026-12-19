import type { SupabaseClient } from '@supabase/supabase-js';
import { SMALL_MAX_BYTES, smallField, smallPathOf } from '#lib/photo-sizes.js';

/**
 * The server's side of small photo copies (src/lib/photo-sizes.ts): reading one from a form,
 * saving it beside the photo, removing both together, and reading either for a photo route.
 *
 * A form's small copy is paired with its photo when the form is read (`pairSmall`), so the code
 * that uploads the photo finds it by the photo itself (`uploadSmall`) without every save
 * function taking another argument.
 */

type Bucket = ReturnType<SupabaseClient['storage']['from']>;

const smallCopies = new WeakMap<File, File>();

/** Pairs the small copy sent with `field` (as `<field>Small`) with that photo, if it's sound. */
export function pairSmall(form: FormData, photo: File | null, field = 'photo') {
	if (!photo) return;
	const small = form.get(smallField(field));
	if (small instanceof File && small.type === 'image/jpeg' && small.size > 0) {
		if (small.size <= SMALL_MAX_BYTES) smallCopies.set(photo, small);
	}
}

/**
 * Saves the photo's small copy beside it (`path` is where the photo went), when the form sent
 * one. A failure only costs the small copy: the photo is saved, and shows at full size.
 */
export async function uploadSmall(bucket: Bucket, path: string, photo: File) {
	const small = smallCopies.get(photo);
	if (!small) return;
	const { error } = await bucket.upload(smallPathOf(path), small, {
		contentType: 'image/jpeg',
		upsert: false
	});
	if (error) console.warn('[photos] small copy not saved', error.message);
}

/** Photo paths with their small copies, for removing them together (missing ones are fine). */
export const withSmall = (paths: readonly string[]) =>
	paths.flatMap((path) => [path, smallPathOf(path)]);

/** A stored photo for a photo route: its small copy when asked and there is one, else itself. */
export async function downloadPhoto(bucket: Bucket, path: string, small: boolean) {
	if (small) {
		const { data } = await bucket.download(smallPathOf(path));
		if (data) return data;
	}
	const { data } = await bucket.download(path);
	return data ?? null;
}

/**
 * Why Storage turned a photo down, in words someone can act on (its own message is logged).
 * `fallback` is the usual "didn't upload, try again".
 */
export function uploadProblem(problem: { message?: string } | null, fallback: string): string {
	const said = problem?.message ?? '';
	if (/bucket not found/i.test(said))
		return 'Photos aren’t set up here yet. Run npm run db:push, then try again.';
	if (/row-level security|unauthori[sz]ed|forbidden/i.test(said))
		return 'The photo store wouldn’t take it (its permissions). Run npm run db:push, then try again.';
	if (/schema is invalid|incompatible/i.test(said))
		return 'A database rule is stopping photos. Run npm run db:push, then try again.';
	if (/maximum allowed size|too large|payload/i.test(said)) return 'That photo is too big.';
	if (/mime|content type/i.test(said)) return 'That photo type isn’t supported.';
	return fallback;
}
