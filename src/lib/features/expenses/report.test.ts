import { describe, expect, it } from 'vitest';
import { addDays, daysBetween } from '#lib/time.js';
import {
	biggestExpenses,
	describePeriod,
	describeRange,
	historyStart,
	monthRange,
	paceOf,
	paidByTotals,
	periodHistory,
	periodOf,
	periodRange,
	previousName,
	previousRange,
	shiftPeriod
} from './report.js';

const daysBetweenRange = (range: { from: string; to: string }) =>
	daysBetween(range.from, range.to) + 1;
const addDaysISO = addDays;

const spend = (spentOn: string, amountCents: number, paidBy = 'b') => ({
	id: `${spentOn}-${amountCents}`,
	description: 'x',
	amountCents,
	category: 'groceries' as const,
	spentOn,
	paidBy
});
const november = monthRange('2026-11-20');

describe('ranges', () => {
	it('finds the whole month and the one before', () => {
		expect(november).toEqual({ from: '2026-11-01', to: '2026-11-30' });
		expect(previousRange(november)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
		expect(previousRange(monthRange('2026-01-10'))).toEqual({
			from: '2025-12-01',
			to: '2025-12-31'
		});
	});

	it('steps back a custom range by its own length', () => {
		expect(previousRange({ from: '2026-11-10', to: '2026-11-16' })).toEqual({
			from: '2026-11-03',
			to: '2026-11-09'
		});
	});

	it('names ranges in words', () => {
		expect(describeRange(november)).toBe('November 2026');
		expect(describeRange({ from: '2026-11-03', to: '2026-11-16' })).toBe('3 Nov to 16 Nov 2026');
	});
});

describe('paceOf', () => {
	const expenses = [spend('2026-11-01', 1000), spend('2026-11-03', 500), spend('2026-10-31', 9999)];

	it('runs a total day by day, ignoring other months', () => {
		expect(paceOf(expenses, november).slice(0, 4)).toEqual([1000, 1000, 1500, 1500]);
		expect(paceOf(expenses, november)).toHaveLength(30);
	});

	it('stops at today for this month', () => {
		expect(paceOf(expenses, november, '2026-11-05')).toHaveLength(5);
	});
});

describe('who paid and the biggest spends', () => {
	const expenses = [
		spend('2026-11-02', 3000, 'b'),
		spend('2026-11-04', 5000, 'c'),
		spend('2026-11-05', 1000, 'b')
	];

	it('totals by payer, biggest first', () => {
		expect(paidByTotals(expenses, november)).toEqual([
			{ personId: 'c', cents: 5000 },
			{ personId: 'b', cents: 4000 }
		]);
	});

	it('lists the biggest first', () => {
		expect(biggestExpenses(expenses, november, 2).map((e) => e.amountCents)).toEqual([5000, 3000]);
	});
});

describe('periods', () => {
	it('weeks run Monday to Sunday', () => {
		// 30 Nov 2026 is a Monday; 6 Dec a Sunday.
		expect(periodRange('week', '2026-12-03')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
		expect(periodRange('week', '2026-11-29')).toEqual({ from: '2026-11-23', to: '2026-11-29' });
	});

	it('fortnights are fixed pairs of weeks, the same whichever day you ask from', () => {
		const a = periodRange('fortnight', '2026-11-30');
		expect(daysBetweenRange(a)).toBe(14);
		expect(periodRange('fortnight', a.to)).toEqual(a);
		const next = shiftPeriod('fortnight', a, 1);
		expect(next.from).toBe(addDaysISO(a.from, 14));
		expect(shiftPeriod('fortnight', next, -1)).toEqual(a);
		// Anchored on Monday 1 Jan 2024.
		expect(periodRange('fortnight', '2024-01-10')).toEqual({
			from: '2024-01-01',
			to: '2024-01-14'
		});
		expect(periodRange('fortnight', '2023-12-31')).toEqual({
			from: '2023-12-18',
			to: '2023-12-31'
		});
	});

	it('steps months as months', () => {
		const november = periodRange('month', '2026-11-30');
		expect(shiftPeriod('month', november, -1)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
	});

	it('recognises a range that is exactly a period', () => {
		expect(periodOf({ from: '2026-11-23', to: '2026-11-29' })).toBe('week');
		expect(periodOf({ from: '2026-11-01', to: '2026-11-30' })).toBe('month');
		expect(periodOf({ from: '2026-11-02', to: '2026-11-09' })).toBe(null);
	});

	it('names periods the way you’d say them', () => {
		const today = '2026-12-02';
		const week = periodRange('week', today);
		expect(describePeriod('week', week, today)).toBe('This week');
		expect(describePeriod('week', shiftPeriod('week', week, -1), today)).toBe('Last week');
		expect(describePeriod('week', shiftPeriod('week', week, -2), today)).toBe(
			'16 Nov to 22 Nov 2026'
		);
		expect(previousName('week', week, today)).toBe('last week');
		expect(previousName('week', shiftPeriod('week', week, -1), today)).toBe('the week before');
		expect(previousName('month', periodRange('month', today), today)).toBe('November');
	});

	it('totals the last few periods, oldest first', () => {
		const range = periodRange('week', '2026-11-30');
		const history = periodHistory(
			[spend('2026-12-01', 500), spend('2026-11-24', 700)],
			'week',
			range,
			3
		);
		expect(history.map((p) => [p.range.from, p.cents, p.label])).toEqual([
			['2026-11-16', 0, '16 Nov'],
			['2026-11-23', 700, '23 Nov'],
			['2026-11-30', 500, '30 Nov']
		]);
		expect(historyStart('week', range, 3)).toBe('2026-11-16');
	});
});
