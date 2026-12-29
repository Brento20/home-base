import { describe, expect, it } from 'vitest';
import {
	domainsOf,
	domainsTouchedBy,
	freshFor,
	isDataKey,
	monthKey,
	pageKey,
	pageKeysFor,
	pageOfKey
} from './domains.js';

describe('data domains', () => {
	it('names a page’s piece by its route, params and (where it counts) its query', () => {
		const key = pageKey('list', { id: 'abc' }, '?ignored=1');
		expect(key).toBe('lists:page:list:/lists/abc');
		expect(pageOfKey(key)).toEqual({
			name: 'list',
			params: { id: 'abc' },
			path: '/lists/abc',
			search: ''
		});
		const reports = pageKey('reports', { groupId: 'g1' }, '?period=week');
		expect(reports).toBe('money:page:reports:/money/g1/reports?period=week');
		expect(pageOfKey(reports)?.search).toBe('?period=week');
	});

	it('refuses pieces it doesn’t know, or a page under the wrong domain', () => {
		expect(isDataKey('tasks:week')).toBe(true);
		expect(isDataKey(monthKey('2026-11'))).toBe(true);
		expect(isDataKey('lists:page:list:/lists/abc')).toBe(true);
		expect(isDataKey('money:page:list:/lists/abc')).toBe(false);
		expect(isDataKey('lists:page:nope:/lists/abc')).toBe(false);
		expect(isDataKey('lists:page:list:/plans/abc')).toBe(false);
		expect(isDataKey('secrets')).toBe(false);
	});

	it('finds the pieces for an address, preferring a fixed page over one with a param', () => {
		const at = (path: string) => new URL(path, 'https://home.test');
		expect(pageKeysFor(at('/lists/abc'))).toEqual(['lists:page:list:/lists/abc']);
		expect(pageKeysFor(at('/lists/past'))).toEqual(['lists:page:listsPast:/lists/past']);
		expect(pageKeysFor(at('/lists/tasks'))).toEqual([]);
		expect(pageKeysFor(at('/money/g1'))).toEqual([
			'money:page:groupLayout:/money/g1',
			'money:page:group:/money/g1'
		]);
		expect(pageKeysFor(at('/money/new'))).toEqual([]);
		expect(pageKeysFor(at('/plans/new?text=Picnic%20day'))).toEqual(
			pageKeysFor(at('/plans/new?text=Picnic+day'))
		);
	});

	it('a page is stale when any domain it shows changes', () => {
		expect(domainsOf('plans:page:plan:/plans/p1')).toEqual(['plans', 'people']);
		expect(domainsOf('tasks:week')).toEqual(['tasks']);
		// The calendar's month shows dinners and workouts (tasks) beside plans.
		expect(domainsOf('plans:month:2026-12')).toEqual(['plans', 'tasks']);
		expect(freshFor('lists:active')).toBeLessThan(freshFor('notes'));
	});

	it('works out what a save changed from its form’s address', () => {
		expect(domainsTouchedBy('https://x/lists/abc?/tick')).toContain('lists');
		expect(domainsTouchedBy('https://x/lists/tasks/t1?/complete')).toEqual(
			expect.arrayContaining(['tasks', 'scores'])
		);
		expect(domainsTouchedBy('https://x/goal/gear?/save')).toEqual(['goals', 'lists']);
		expect(domainsTouchedBy('https://x/goal/measure?/mark')).toEqual(
			domainsTouchedBy('https://x/goal?/tick')
		);
		expect(domainsTouchedBy('https://x/money/g1/expenses/new')).toEqual(['money']);
		expect(domainsTouchedBy('https://x/profile/edit')).toBe('all');
		expect(domainsTouchedBy(null)).toBe('all');
	});
});
