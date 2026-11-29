import { describe, expect, it } from 'vitest';
import {
	FRESH_MS,
	KEEP_MS,
	keepableData,
	pageOfData,
	savedKey,
	savedKind,
	savedUse,
	screenOf
} from './saved-data.js';

const at = (path: string) => new URL(path, 'https://home.test');

describe('saved data', () => {
	it('keeps page data, screens and the scrolling lists, nothing else', () => {
		expect(savedKind(at('/money/g1/reports/__data.json?x-sveltekit-invalidated=001'), null)).toBe(
			'data'
		);
		expect(savedKind(at('/screen/money'), 'application/json')).toBe('screen');
		expect(savedKind(at('/feed/older?before=x&limit=5'), 'application/json')).toBe('json');
		expect(savedKind(at('/feed/older?before=x'), 'text/html')).toBeNull();
		expect(savedKind(at('/money/g1/receipt?expense=1'), 'application/json')).toBeNull();
		expect(savedKind(at('/money/work/export'), null)).toBeNull();
	});

	it('saves page data whichever loads the page asked to run', () => {
		const a = savedKey(at('/money/g1/reports/__data.json?period=week&x-sveltekit-invalidated=001'));
		const b = savedKey(at('/money/g1/reports/__data.json?period=week&x-sveltekit-invalidated=111'));
		expect(a).toBe(b);
		expect(a).toBe('https://home.test/money/g1/reports/__data.json?period=week');
		expect(savedKey(at('/money/g1/reports/__data.json?period=month'))).not.toBe(a);
	});

	it('uses a fresh copy as is, a stale one while refetching, an old one not at all', () => {
		expect(savedUse(null)).toBe('fetch');
		expect(savedUse(Number.NaN)).toBe('fetch');
		expect(savedUse(0)).toBe('use');
		expect(savedUse(FRESH_MS - 1)).toBe('use');
		expect(savedUse(FRESH_MS)).toBe('use-and-refetch');
		expect(savedUse(KEEP_MS - 1)).toBe('use-and-refetch');
		expect(savedUse(KEEP_MS)).toBe('fetch');
		// A clock that went backwards: don't trust it.
		expect(savedUse(-5)).toBe('fetch');
	});

	it("doesn't keep page data that's an error or a redirect", () => {
		expect(keepableData('{"type":"data","nodes":[{"type":"data","data":[]}]}')).toBe(true);
		expect(keepableData('{"type":"redirect","location":"/welcome"}')).toBe(false);
		expect(
			keepableData('{"type":"data","nodes":[null,{"type":"error","error":{"message":"x"}}]}')
		).toBe(false);
	});

	it('knows which page or screen a saved copy is for', () => {
		expect(pageOfData(at('/__data.json?x-sveltekit-invalidated=01'))).toBe('/');
		expect(
			pageOfData(
				at('/money/g1/reports/__data.json?period=week&x-sveltekit-trailing-slash=1&hide=Rent')
			)
		).toBe('/money/g1/reports?period=week&hide=Rent');
		expect(pageOfData(at('/screen/money'))).toBeNull();
		expect(screenOf(at('/screen/money'))).toBe('money');
		expect(screenOf(at('/screen/plans?month=2026-11'))).toBe('plans');
		expect(screenOf(at('/money/__data.json'))).toBeNull();
	});
});
