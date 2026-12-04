import { describe, expect, it } from 'vitest';
import { isPoolSeason } from './pool.svelte.js';
import { isSnowSeason } from './snow.svelte.js';

describe('isPoolSeason', () => {
	it('shimmers from Boxing Day to the end of February, both included', () => {
		expect(isPoolSeason('2026-12-25')).toBe(false);
		expect(isPoolSeason('2026-12-26')).toBe(true);
		expect(isPoolSeason('2027-02-28')).toBe(true);
		expect(isPoolSeason('2027-03-01')).toBe(false);
		expect(isPoolSeason('2027-06-15')).toBe(false);
		expect(isPoolSeason('2027-11-30')).toBe(false);
	});

	it('runs over New Year', () => {
		expect(isPoolSeason('2026-12-31')).toBe(true);
		expect(isPoolSeason('2027-01-01')).toBe(true);
		expect(isPoolSeason('2027-01-31')).toBe(true);
	});

	it('takes in 29 February in a leap year, and stops the day after', () => {
		expect(isPoolSeason('2028-02-28')).toBe(true);
		expect(isPoolSeason('2028-02-29')).toBe(true);
		expect(isPoolSeason('2028-03-01')).toBe(false);
	});

	it('starts the day after the snow ends, and never overlaps it', () => {
		expect(isSnowSeason('2026-12-25')).toBe(true);
		expect(isPoolSeason('2026-12-25')).toBe(false);
		expect(isSnowSeason('2026-12-26')).toBe(false);
		expect(isPoolSeason('2026-12-26')).toBe(true);
		for (let day = new Date(Date.UTC(2026, 0, 1)); day.getUTCFullYear() < 2027;) {
			const iso = day.toISOString().slice(0, 10);
			expect(isSnowSeason(iso) && isPoolSeason(iso), iso).toBe(false);
			day = new Date(day.getTime() + 86_400_000);
		}
	});
});
