import { claimCents, financialYearRange, parseFinancialYear } from '#lib/features/expenses/work.js';
import { listWorkExpenses } from '#lib/features/expenses/work.server.js';
import { todayISO } from '#lib/time.js';
import type { PageServerLoad } from './$types';

/** Everything you've marked as work in a financial year (?fy=2025 for 2025–26), from every group. */
export const _read = (async ({ locals, url }) => {
	const today = todayISO();
	const year = parseFinancialYear(url.searchParams.get('fy'), today);
	const expenses = await listWorkExpenses(locals, financialYearRange(year));
	return {
		year,
		thisYear: parseFinancialYear(null, today),
		expenses,
		claimCents: expenses.reduce((sum, expense) => sum + claimCents(expense), 0),
		withoutReceipt: expenses.filter((expense) => !expense.receiptPath).length
	};
}) satisfies PageServerLoad;
