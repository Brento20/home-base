import { describe, expect, it } from 'vitest';
import {
	claimCents,
	financialYear,
	financialYearLabel,
	financialYearRange,
	parseFinancialYear,
	receiptFileName,
	workCsv,
	type WorkExpense
} from './work.js';

const expense = (overrides: Partial<WorkExpense> = {}): WorkExpense => ({
	id: 'a',
	groupId: 'g',
	groupName: 'My spending',
	description: 'Officeworks: printer ink',
	spentOn: '2025-08-14',
	category: 'other',
	amountCents: 8495,
	workPercent: 100,
	receiptPath: 'g/x.jpg',
	...overrides
});

describe('work spending', () => {
	it('knows the Australian financial year', () => {
		expect(financialYear('2025-06-30')).toBe(2024);
		expect(financialYear('2025-07-01')).toBe(2025);
		expect(financialYearRange(2025)).toEqual({ from: '2025-07-01', to: '2026-06-30' });
		expect(financialYearLabel(2025)).toBe('2025–26');
		expect(financialYearLabel(2099)).toBe('2099–00');
	});

	it('reads ?fy, never a year that hasn’t started', () => {
		expect(parseFinancialYear('2024', '2026-11-30')).toBe(2024);
		expect(parseFinancialYear('2027', '2026-11-30')).toBe(2026);
		expect(parseFinancialYear('nope', '2026-03-01')).toBe(2025);
	});

	it('claims the work share, to the cent', () => {
		expect(claimCents(expense({ amountCents: 6500, workPercent: 40 }))).toBe(2600);
		expect(claimCents(expense({ amountCents: 999, workPercent: 33 }))).toBe(330);
	});

	it('names receipts by day, what and amount, never twice the same', () => {
		const taken = new Set<string>();
		expect(receiptFileName(expense(), 'jpg', taken)).toBe(
			'2025-08-14 Officeworks printer ink 84.95.jpg'
		);
		expect(receiptFileName(expense(), 'jpg', taken)).toBe(
			'2025-08-14 Officeworks printer ink 84.95 (2).jpg'
		);
		expect(receiptFileName(expense({ description: 'a/b\\c:"d"' }), 'pdf', taken)).toBe(
			'2025-08-14 a b c d 84.95.pdf'
		);
	});

	it('writes a spreadsheet with the total to claim', () => {
		const csv = workCsv(
			[
				expense(),
				expense({
					id: 'b',
					description: 'Phone, mobile',
					amountCents: 6500,
					workPercent: 40,
					receiptPath: null
				})
			],
			new Map([['a', 'receipts/ink.jpg']])
		);
		const lines = csv.replace('﻿', '').trim().split('\r\n');
		expect(lines[0]).toBe('Date,What,Category,Group,Paid,Work %,Claim,Receipt');
		expect(lines[1]).toBe(
			'2025-08-14,Officeworks: printer ink,Other,My spending,84.95,100,84.95,receipts/ink.jpg'
		);
		expect(lines[2]).toBe('2025-08-14,"Phone, mobile",Other,My spending,65.00,40,26.00,No receipt');
		expect(lines.at(-1)).toBe(',Total to claim,,,,,110.95,');
	});
});
