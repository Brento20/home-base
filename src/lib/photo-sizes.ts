/**
 * Small copies of photos, for the places they show small: avatars beside a name, recipe and
 * postcard thumbnails, a note's photo list. The phone makes the copy when the photo is chosen
 * (`smallCopy` in src/lib/ui/photo.ts), it's sent beside the photo as `<field>Small`, and the
 * server saves it next to the full one (src/lib/server/photo-files.ts). A photo route asked for
 * `?size=small` sends the small copy, or the full photo when there's none (photos from before
 * small copies, until tools/make-small-photos.mjs has made theirs).
 *
 * Shared by the phone, the server and the one-off script, so it imports nothing.
 */

/** The small copy's shorter side (px): a 64 px spot on a 3× screen, cropped to a square. */
export const SMALL_SIDE = 192;
/** JPEG quality for the small copy: plenty at this size, where the detail isn't seen anyway. */
export const SMALL_QUALITY = 0.8;
/** The most a small copy can weigh (bytes); anything bigger isn't one. */
export const SMALL_MAX_BYTES = 150_000;
/** Avatars this size (CSS px) or smaller use the small copy. */
export const SMALL_AVATAR_MAX = SMALL_SIDE / 3;

/** Where a photo's small copy lives: beside it, `.small.jpg` in place of its extension. */
export const smallPathOf = (path: string) => `${path.replace(/\.[^./]+$/, '')}.small.jpg`;

/** Whether a stored file is itself a small copy. */
export const isSmallPath = (path: string) => path.endsWith('.small.jpg');

/** The form field a photo's small copy is sent in. */
export const smallField = (field: string) => `${field}Small`;

/** A photo's address asking for its small copy. Data URLs (sample mode) stay as they are. */
export function smallUrl<T extends string | null | undefined>(url: T): T {
	if (!url || url.startsWith('data:') || url.startsWith('blob:')) return url;
	const at = url.indexOf('?');
	const path = at < 0 ? url : url.slice(0, at);
	const query = new URLSearchParams(at < 0 ? '' : url.slice(at + 1));
	query.set('size', 'small');
	return `${path}?${query}` as T;
}

/** Whether a request to a photo route asks for the small copy. */
export const wantsSmall = (url: URL) => url.searchParams.get('size') === 'small';

/**
 * The stored photos that still need a small copy (for the one-off script): every photo that
 * isn't a small copy itself and hasn't got one.
 */
export function missingSmall(paths: readonly string[]): string[] {
	const present = new Set(paths);
	return paths.filter((path) => !isSmallPath(path) && !present.has(smallPathOf(path)));
}
