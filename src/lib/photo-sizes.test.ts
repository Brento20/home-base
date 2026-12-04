import { describe, expect, it } from 'vitest';
import {
	SMALL_AVATAR_MAX,
	SMALL_QUALITY,
	SMALL_SIDE,
	isSmallPath,
	missingSmall,
	smallPathOf,
	smallUrl,
	wantsSmall
} from './photo-sizes.js';
import * as script from '../../tools/make-small-photos.mjs';

describe('small photo copies', () => {
	it('sit beside the photo, named for it', () => {
		expect(smallPathOf('u1/avatar-1733.jpg')).toBe('u1/avatar-1733.small.jpg');
		expect(smallPathOf('h1/3f2a.png')).toBe('h1/3f2a.small.jpg');
		expect(smallPathOf('h1/3f2a.webp')).toBe('h1/3f2a.small.jpg');
		expect(smallPathOf('h.1/no-extension')).toBe('h.1/no-extension.small.jpg');
		expect(isSmallPath('h1/3f2a.small.jpg')).toBe(true);
		expect(isSmallPath('h1/3f2a.jpg')).toBe(false);
	});

	it('are asked for with ?size=small, keeping the address’s own query', () => {
		expect(smallUrl('/avatars/p1?v=avatar-1.jpg')).toBe('/avatars/p1?v=avatar-1.jpg&size=small');
		expect(smallUrl('/postcards/c1/photo')).toBe('/postcards/c1/photo?size=small');
		expect(smallUrl(null)).toBeNull();
		// Sample mode's data URLs, and a preview just chosen, stay as they are.
		expect(smallUrl('data:image/jpeg;base64,AAAA')).toBe('data:image/jpeg;base64,AAAA');
		expect(smallUrl('blob:https://x/1')).toBe('blob:https://x/1');
		expect(wantsSmall(new URL('https://x/a?v=1&size=small'))).toBe(true);
		expect(wantsSmall(new URL('https://x/a?v=1'))).toBe(false);
	});

	it('cover avatars up to a 3× screen’s worth of pixels', () => {
		expect(SMALL_AVATAR_MAX * 3).toBe(SMALL_SIDE);
	});

	it('are made for every photo still missing one, and never for a small copy', () => {
		expect(
			missingSmall(['a/1.jpg', 'a/1.small.jpg', 'a/2.png', 'b/3.webp', 'b/4.small.jpg'])
		).toEqual(['a/2.png', 'b/3.webp']);
	});

	it('are named and sized the same by the one-off script', () => {
		for (const path of ['u1/avatar-1.jpg', 'h1/x.png', 'h.1/y']) {
			expect(script.smallPathOf(path)).toBe(smallPathOf(path));
		}
		expect(script.SMALL_SIDE).toBe(SMALL_SIDE);
		expect(script.SMALL_QUALITY).toBe(SMALL_QUALITY * 100);
		expect(script.missingSmall(['a/1.jpg', 'a/2.jpg', 'a/2.small.jpg'])).toEqual(['a/1.jpg']);
	});
});
