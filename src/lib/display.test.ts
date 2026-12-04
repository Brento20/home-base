import { describe, expect, it } from 'vitest';
import { DEFAULT_DISPLAY, parseDisplay } from './display.js';

describe('display preferences', () => {
	it('starts as designed when nothing is saved', () => {
		expect(parseDisplay(null)).toEqual(DEFAULT_DISPLAY);
		expect(parseDisplay({})).toEqual(DEFAULT_DISPLAY);
	});

	it('keeps what it recognises and defaults the rest', () => {
		expect(
			parseDisplay({
				reduceGlow: true,
				todayCardLimit: 3,
				todayCardLayout: 'list',
				settleNudge: 100,
				poolLight: true,
				extra: 1
			})
		).toEqual({
			...DEFAULT_DISPLAY,
			reduceGlow: true,
			todayCardLimit: 3,
			todayCardLayout: 'list',
			settleNudge: 100,
			poolLight: true
		});
	});

	it('ignores values it does not know', () => {
		expect(
			parseDisplay({
				reduceGlow: 'yes',
				todayCardLimit: 4,
				todayCardLayout: 'grid',
				poolLight: 1,
				poolTime: 'dusk',
				poolSpeed: '2',
				poolFocus: Number.NaN
			})
		).toEqual(DEFAULT_DISPLAY);
	});

	it('keeps the pool light’s settings to their ranges and steps', () => {
		expect(
			parseDisplay({ poolTime: 'night', poolSpeed: 1.53, poolFocus: 9, poolAberration: -1 })
		).toEqual({
			...DEFAULT_DISPLAY,
			poolTime: 'night',
			poolSpeed: 1.55,
			poolFocus: 3,
			poolAberration: 0
		});
		expect(parseDisplay({ poolSpeed: 0.1 }).poolSpeed).toBe(0.25);
		expect(parseDisplay({ poolFocus: 2.34 }).poolFocus).toBe(2.3);
		expect(DEFAULT_DISPLAY).toMatchObject({
			poolTime: 'dynamic',
			poolSpeed: 1,
			poolFocus: 1.9,
			poolAberration: 1.7
		});
	});
});
