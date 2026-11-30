import type { GroupContext } from '#lib/data/pages.server.js';
import { fail, redirect } from '@sveltejs/kit';
import {
	deleteExpense,
	getExpense,
	getGroup,
	parseExpenseForm,
	saveExpense
} from '#lib/features/expenses/expenses.server.js';
import { expenseFormValues } from '#lib/features/expenses/form.js';
import { getHousehold } from '#lib/features/household/household.server.js';
import {
	applyReceipt,
	receiptFromForm,
	removeReceiptFile
} from '#lib/features/expenses/receipt-files.server.js';
import { getWorkPercent, setWorkPercent } from '#lib/features/expenses/work.server.js';
import type { Actions, PageServerLoad } from './$types';

export const _read = (async ({ locals, params, parent }) => {
	const { group, me } = (await parent()) as Awaited<ReturnType<typeof parent>> & GroupContext;
	const [expense, workPercent] = await Promise.all([
		getExpense(locals, group.id, params.expenseId),
		getWorkPercent(locals, params.expenseId)
	]);
	return { expense, values: expenseFormValues(group.memberIds, me.id, expense, workPercent) };
}) satisfies PageServerLoad;

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const group = await getGroup(locals, params.groupId);
		const [{ me }, before] = await Promise.all([
			getHousehold(locals),
			getExpense(locals, group.id, params.expenseId)
		]);
		const form = await request.formData();
		const { values, errors, input } = parseExpenseForm(form, group.memberIds);
		const receipt = receiptFromForm(form, group.id);
		if (receipt.problem) errors.receipt = receipt.problem;
		if (!input || receipt.problem) return fail(400, { values, errors });

		const { message } = await saveExpense(locals, group.id, params.expenseId, input);
		if (message) return fail(400, { values, errors: { split: message } });
		await applyReceipt(
			locals,
			group.id,
			params.expenseId,
			receipt.plan,
			before.receiptPath ?? null
		);
		await setWorkPercent(
			locals,
			params.expenseId,
			values.work ? Number(values.workPercent) : null,
			input.paidBy === me.id
		);

		redirect(303, `/money/${group.id}`);
	},

	delete: async ({ locals, params }) => {
		const expense = await getExpense(locals, params.groupId, params.expenseId);
		await removeReceiptFile(locals, expense.receiptPath);
		await deleteExpense(locals, params.groupId, params.expenseId);
		redirect(303, `/money/${params.groupId}`);
	}
};
