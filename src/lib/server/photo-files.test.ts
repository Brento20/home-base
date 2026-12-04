import { describe, expect, it } from 'vitest';
import { downloadPhoto, pairSmall, uploadSmall, withSmall } from './photo-files.js';

/** A storage bucket held in memory, enough for these helpers. */
function fakeBucket(files: Record<string, Blob> = {}) {
	const store = new Map(Object.entries(files));
	const uploads: string[] = [];
	return {
		store,
		uploads,
		async upload(path: string, file: Blob) {
			if (store.has(path)) return { error: { message: 'exists' } };
			store.set(path, file);
			uploads.push(path);
			return { error: null };
		},
		async download(path: string) {
			const file = store.get(path);
			return file ? { data: file, error: null } : { data: null, error: { message: 'not found' } };
		}
	};
}

const jpeg = (name: string, size = 10) =>
	new File([new Uint8Array(size)], name, { type: 'image/jpeg' });

describe('small photo copies on the server', () => {
	it('saves the small copy a form sent, beside the photo', async () => {
		const photo = jpeg('photo.jpg');
		const form = new FormData();
		form.set('photo', photo);
		form.set('photoSmall', jpeg('small.jpg'));
		pairSmall(form, photo);
		const bucket = fakeBucket();
		await uploadSmall(bucket as never, 'h1/abc.jpg', photo);
		expect(bucket.uploads).toEqual(['h1/abc.small.jpg']);
	});

	it('ignores a missing, empty, too-big or non-JPEG small copy', async () => {
		for (const small of [
			null,
			jpeg('s.jpg', 0),
			jpeg('s.jpg', 200_000),
			new File(['x'], 's.png', { type: 'image/png' })
		]) {
			const photo = jpeg('photo.jpg');
			const form = new FormData();
			if (small) form.set('photoSmall', small);
			pairSmall(form, photo);
			const bucket = fakeBucket();
			await uploadSmall(bucket as never, 'h1/abc.jpg', photo);
			expect(bucket.uploads).toEqual([]);
		}
	});

	it('removes photos with their small copies', () => {
		expect(withSmall(['a/1.jpg', 'b/2.png'])).toEqual([
			'a/1.jpg',
			'a/1.small.jpg',
			'b/2.png',
			'b/2.small.jpg'
		]);
	});

	it('sends the small copy when asked and there is one, else the photo', async () => {
		const full = jpeg('full.jpg', 50);
		const small = jpeg('small.jpg', 5);
		const both = fakeBucket({ 'h1/x.jpg': full, 'h1/x.small.jpg': small });
		expect(await downloadPhoto(both as never, 'h1/x.jpg', true)).toBe(small);
		expect(await downloadPhoto(both as never, 'h1/x.jpg', false)).toBe(full);
		const older = fakeBucket({ 'h1/y.jpg': full });
		expect(await downloadPhoto(older as never, 'h1/y.jpg', true)).toBe(full);
		expect(await downloadPhoto(older as never, 'h1/z.jpg', true)).toBeNull();
	});
});
