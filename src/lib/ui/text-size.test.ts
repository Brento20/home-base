import { describe, expect, it } from 'vitest';
import { isLargeText } from './text-size.js';

describe('Larger Text', () => {
	it('starts at XXL (21px body), not at the default or a size up', () => {
		expect(isLargeText(17)).toBe(false);
		expect(isLargeText(19)).toBe(false);
		expect(isLargeText(21)).toBe(true);
		expect(isLargeText(53)).toBe(true);
	});
});
