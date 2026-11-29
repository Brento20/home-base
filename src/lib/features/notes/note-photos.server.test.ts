import { describe, expect, it } from 'vitest';
import { photosFromForm } from './note-photos.server.js';

const KEPT = '0b9f6c2e-3a51-4d7e-9c1a-2f4b8e6d1a90';
const jpeg = (name = 'qr.jpg', size = 1000) =>
	new File([new Uint8Array(size)], name, { type: 'image/jpeg' });

function form(list: unknown, files: Record<string, File> = {}) {
	const data = new FormData();
	if (list !== undefined)
		data.set('photos', typeof list === 'string' ? list : JSON.stringify(list));
	for (const [key, file] of Object.entries(files)) data.set(key, file);
	return data;
}

describe('photosFromForm', () => {
	it('leaves photos alone when the form sent no list (no script ran)', () => {
		expect(photosFromForm(form(undefined))).toEqual({ plan: null, problem: null });
	});

	it('reads kept and new photos, in order, with their names', () => {
		const file = jpeg();
		const { plan, problem } = photosFromForm(
			form(
				[
					{ file: 0, name: ' Lounge lamp ' },
					{ id: KEPT, name: 'Bedroom' }
				],
				{ photo_file_0: file }
			)
		);
		expect(problem).toBeNull();
		expect(plan?.add).toEqual([{ file: expect.any(File), name: 'Lounge lamp', position: 0 }]);
		expect(plan?.keep).toEqual([{ id: KEPT, name: 'Bedroom', position: 1 }]);
	});

	it('an empty list means take them all off', () => {
		expect(photosFromForm(form([])).plan).toEqual({ keep: [], add: [] });
	});

	it('refuses too many, long names, missing files and the wrong kind of file', () => {
		const many = Array.from({ length: 13 }, () => ({ id: KEPT, name: '' }));
		expect(photosFromForm(form(many)).problem).toMatch(/Up to 12/);
		expect(photosFromForm(form([{ id: KEPT, name: 'x'.repeat(61) }])).problem).toMatch(/under 60/);
		expect(photosFromForm(form([{ file: 0, name: '' }])).problem).toMatch(/didn’t come through/);
		const gif = new File([new Uint8Array(10)], 'a.gif', { type: 'image/gif' });
		expect(photosFromForm(form([{ file: 0, name: '' }], { photo_file_0: gif })).problem).toMatch(
			/isn’t supported/
		);
		expect(photosFromForm(form('not json')).problem).toMatch(/didn’t come through/);
	});

	it('ignores ids that aren’t photo ids', () => {
		expect(photosFromForm(form([{ id: '../../etc', name: 'x' }])).plan).toEqual({
			keep: [],
			add: []
		});
	});
});
