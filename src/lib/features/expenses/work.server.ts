import { dbError } from '#lib/server/db.js';
import {
	sampleExpenseGroups,
	sampleExpenses,
	sampleProfiles,
	sampleWorkMarks
} from '#lib/server/sample-data.js';
import type { CategoryKey } from './categories.js';
import type { WorkExpense } from './work.js';
import type { DateRange } from './report.js';

/**
 * Your work marks (expense_work_marks, 20261203000000_money_personal_receipts.sql): private to
 * you, only on what you paid. Each says how much of the expense was for work.
 */

const meId = (locals: App.Locals) => locals.user?.id ?? sampleProfiles[0].id;
/** Before the migration has run, there are no marks rather than an error. */
const missingTable = (code?: string) => code === '42P01' || code === 'PGRST205';

/** How much of an expense you've marked as work, or null if you haven't. */
export async function getWorkPercent(
	locals: App.Locals,
	expenseId: string
): Promise<number | null> {
	if (!locals.supabase) return sampleWorkMarks.get(expenseId) ?? null;
	const { data, error } = await locals.supabase
		.from('expense_work_marks')
		.select('work_percent')
		.eq('expense_id', expenseId)
		.eq('profile_id', meId(locals))
		.maybeSingle();
	if (error && !missingTable(error.code)) dbError(error);
	return data?.work_percent ?? null;
}

/**
 * Marks an expense as work (with how much of it), or clears the mark. Only on what you paid: a
 * mark on an expense someone else paid is cleared rather than kept.
 */
export async function setWorkPercent(
	locals: App.Locals,
	expenseId: string,
	percent: number | null,
	paidByMe: boolean
) {
	const keep = paidByMe ? percent : null;
	if (!locals.supabase) {
		if (keep === null) sampleWorkMarks.delete(expenseId);
		else sampleWorkMarks.set(expenseId, keep);
		return;
	}
	const marks = locals.supabase.from('expense_work_marks');
	const { error } =
		keep === null
			? await marks.delete().eq('expense_id', expenseId).eq('profile_id', meId(locals))
			: await marks.upsert(
					{ expense_id: expenseId, profile_id: meId(locals), work_percent: keep },
					{ onConflict: 'expense_id,profile_id' }
				);
	if (error && !missingTable(error.code)) dbError(error);
}

/** The ids of every expense you've marked, for the "Work" tag in lists. */
export async function workMarkedIds(locals: App.Locals): Promise<Set<string>> {
	if (!locals.supabase) return new Set(sampleWorkMarks.keys());
	const { data, error } = await locals.supabase
		.from('expense_work_marks')
		.select('expense_id')
		.eq('profile_id', meId(locals));
	if (error && !missingTable(error.code)) dbError(error);
	return new Set((data ?? []).map((row) => row.expense_id as string));
}

interface MarkRow {
	work_percent: number;
	expenses: {
		id: string;
		group_id: string;
		description: string;
		spent_on: string;
		category: CategoryKey;
		amount_cents: number;
		paid_by: string;
		receipt_path: string | null;
		expense_groups: { name: string } | null;
	} | null;
}

/** Everything you've marked as work in a date range, oldest first, from every group you're in. */
export async function listWorkExpenses(
	locals: App.Locals,
	range: DateRange
): Promise<WorkExpense[]> {
	const me = meId(locals);
	const within = (date: string) => date >= range.from && date <= range.to;

	if (!locals.supabase) {
		return sampleExpenses
			.filter((e) => sampleWorkMarks.has(e.id) && e.paidBy === me && within(e.spentOn))
			.map((e) => ({
				id: e.id,
				groupId: e.groupId,
				groupName: sampleExpenseGroups.find((group) => group.id === e.groupId)?.name ?? '',
				description: e.description,
				spentOn: e.spentOn,
				category: e.category,
				amountCents: e.amountCents,
				workPercent: sampleWorkMarks.get(e.id) ?? 100,
				receiptPath: e.receiptPath ?? null
			}))
			.sort((a, b) => a.spentOn.localeCompare(b.spentOn));
	}

	const { data, error } = await locals.supabase
		.from('expense_work_marks')
		.select(
			'work_percent, expenses!inner ( id, group_id, description, spent_on, category, amount_cents, paid_by, receipt_path, expense_groups ( name ) )'
		)
		.eq('profile_id', me)
		.gte('expenses.spent_on', range.from)
		.lte('expenses.spent_on', range.to);
	if (error && !missingTable(error.code)) dbError(error);

	return ((data ?? []) as unknown as MarkRow[])
		.flatMap((row) => {
			const e = row.expenses;
			// Only what you paid: a mark stays if the payer was later changed, but isn't claimed.
			if (!e || e.paid_by !== me || !within(e.spent_on)) return [];
			return [
				{
					id: e.id,
					groupId: e.group_id,
					groupName: e.expense_groups?.name ?? '',
					description: e.description,
					spentOn: e.spent_on,
					category: e.category,
					amountCents: e.amount_cents,
					workPercent: row.work_percent,
					receiptPath: e.receipt_path
				}
			];
		})
		.sort((a, b) => a.spentOn.localeCompare(b.spentOn));
}
