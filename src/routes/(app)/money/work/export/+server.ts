import { downloadReceipt, receiptExtension } from '#lib/features/expenses/receipt-files.server.js';
import {
	financialYearLabel,
	financialYearRange,
	parseFinancialYear,
	receiptFileName,
	workCsv
} from '#lib/features/expenses/work.js';
import { listWorkExpenses } from '#lib/features/expenses/work.server.js';
import { zipStream, type ZipEntry } from '#lib/server/zip.js';
import { todayISO } from '#lib/time.js';
import type { RequestHandler } from './$types';

/**
 * The tax-time download: a zip of a financial year's work expenses, a spreadsheet of them (what,
 * when, how much for work, the total to claim) and every receipt, named so they sort by date and
 * match the spreadsheet's Receipt column.
 */
export const GET: RequestHandler = async ({ locals, url }) => {
	const year = parseFinancialYear(url.searchParams.get('fy'), todayISO());
	const label = financialYearLabel(year).replace('–', '-');
	const expenses = await listWorkExpenses(locals, financialYearRange(year));

	const taken = new Set<string>();
	const names = new Map<string, string>();
	const receipts: ZipEntry[] = [];
	for (const expense of expenses) {
		const path = expense.receiptPath;
		if (!path) continue;
		const name = `receipts/${receiptFileName(expense, receiptExtension(path), taken)}`;
		names.set(expense.id, name);
		receipts.push({
			name,
			load: async () => (await downloadReceipt(locals, path))?.bytes ?? null
		});
	}

	const csv = new TextEncoder().encode(workCsv(expenses, names));
	const zip = zipStream([
		{ name: `Work expenses ${label}.csv`, load: async () => csv },
		...receipts
	]);
	return new Response(zip, {
		headers: {
			'content-type': 'application/zip',
			'content-disposition': `attachment; filename="work-expenses-${label}.zip"`,
			'cache-control': 'private, no-store'
		}
	});
};
