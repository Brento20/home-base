import { categoryLabel, type CategoryKey } from './categories.js';
import type { DateRange } from './report.js';

/**
 * Work spending, for tax time. Australia's financial year runs 1 July to 30 June; a year is
 * known by the year it starts in (2025 is 2025–26).
 */

/** The financial year a date falls in, by its starting year. */
export function financialYear(dateISO: string): number {
	const year = Number(dateISO.slice(0, 4));
	return Number(dateISO.slice(5, 7)) >= 7 ? year : year - 1;
}

export function financialYearRange(start: number): DateRange {
	return { from: `${start}-07-01`, to: `${start + 1}-06-30` };
}

/** "2025–26". */
export const financialYearLabel = (start: number) =>
	`${start}–${String((start + 1) % 100).padStart(2, '0')}`;

/** Reads ?fy=2025, or the year today is in. */
export function parseFinancialYear(value: string | null, today: string): number {
	const year = Number(value);
	const now = financialYear(today);
	return Number.isInteger(year) && year >= 2000 && year <= now ? year : now;
}

export interface WorkExpense {
	id: string;
	groupId: string;
	groupName: string;
	description: string;
	spentOn: string;
	category: CategoryKey;
	/** What you paid. */
	amountCents: number;
	/** How much of it was for work, 1–100. */
	workPercent: number;
	receiptPath: string | null;
}

/** The part you'd claim: the work share of what you paid, to the cent. */
export const claimCents = (expense: Pick<WorkExpense, 'amountCents' | 'workPercent'>) =>
	Math.round((expense.amountCents * expense.workPercent) / 100);

/** Whole dollars and cents for a spreadsheet: "84.95". */
const dollars = (cents: number) => (cents / 100).toFixed(2);

function csvCell(value: string | number) {
	const text = String(value);
	return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A file name a receipt gets in the download: "2025-08-14 Officeworks ink 84.95.jpg". */
export function receiptFileName(expense: WorkExpense, extension: string, taken: Set<string>) {
	const words = expense.description
		.replace(/[^\p{L}\p{N} &'-]+/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 50);
	const base = `${expense.spentOn} ${words} ${dollars(expense.amountCents)}`.trim();
	let name = `${base}.${extension}`;
	for (let n = 2; taken.has(name); n += 1) name = `${base} (${n}).${extension}`;
	taken.add(name);
	return name;
}

/** The spreadsheet in the download: one row per expense, then the total to claim. */
export function workCsv(expenses: WorkExpense[], receiptNames: Map<string, string>): string {
	const rows: (string | number)[][] = [
		['Date', 'What', 'Category', 'Group', 'Paid', 'Work %', 'Claim', 'Receipt']
	];
	for (const expense of expenses) {
		rows.push([
			expense.spentOn,
			expense.description,
			categoryLabel(expense.category),
			expense.groupName,
			dollars(expense.amountCents),
			expense.workPercent,
			dollars(claimCents(expense)),
			receiptNames.get(expense.id) ?? 'No receipt'
		]);
	}
	const total = expenses.reduce((sum, expense) => sum + claimCents(expense), 0);
	rows.push([], ['', 'Total to claim', '', '', '', '', dollars(total), '']);
	// Excel reads UTF-8 properly with the byte-order mark.
	return '﻿' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
