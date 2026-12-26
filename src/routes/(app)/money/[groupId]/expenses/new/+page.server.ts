import type { GroupContext } from '#lib/data/pages.server.js';
import { fail, redirect } from '@sveltejs/kit';
import { getHousehold } from '#lib/features/household/household.server.js';
import { getGroup, parseExpenseForm, saveExpense } from '#lib/features/expenses/expenses.server.js';
import { expenseFormValues } from '#lib/features/expenses/form.js';
import { isFrequency } from '#lib/features/expenses/recurring.js';
import { startRecurring } from '#lib/features/expenses/recurring.server.js';
import { readReceipt } from '#lib/features/expenses/receipt.server.js';
import {
	applyReceipt,
	keepPendingReceipt,
	receiptFromForm
} from '#lib/features/expenses/receipt-files.server.js';
import { setWorkPercent } from '#lib/features/expenses/work.server.js';
import { aiConfigured } from '#lib/server/ai.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

export const _read = (async ({ parent }) => {
	const { me, people } = (await parent()) as Awaited<ReturnType<typeof parent>> & GroupContext;
	const here = people.filter((person) => !person.former).map((person) => person.id);
	return { values: expenseFormValues(here, me.id) };
}) satisfies PageServerLoad;

export const actions: Actions = {
	create: async ({ request, locals, params }) => {
		const group = await getGroup(locals, params.groupId);
		const { me } = await getHousehold(locals);
		const form = await request.formData();
		const repeat = form.get('repeat');
		const { values, errors, input } = parseExpenseForm(form, group.memberIds);
		const receipt = receiptFromForm(form, group.id);
		if (receipt.problem) errors.receipt = receipt.problem;
		if (!input || receipt.problem)
			return fail(400, { values, errors, repeat: String(repeat ?? 'none') });

		// "Repeats": saved now, then it adds itself from this date (recurring.server.ts). A
		// receipt and a work mark belong to one expense, so a repeating bill doesn't take them.
		if (isFrequency(repeat)) {
			const { message } = await startRecurring(locals, group.id, input, repeat);
			if (message) return fail(400, { values, errors: { split: message }, repeat: String(repeat) });
			redirect(303, `/money/${group.id}`);
		}

		const { id, message } = await saveExpense(locals, group.id, null, input);
		if (message || !id)
			return fail(400, { values, errors: { split: message ?? '' }, repeat: 'none' });
		await applyReceipt(locals, group.id, id, receipt.plan, null);
		if (values.work)
			await setWorkPercent(locals, id, Number(values.workPercent), input.paidBy === me.id);

		redirect(303, `/money/${group.id}`);
	},

	/**
	 * "Scan a receipt": fills the form from the photo, or says to fill it in by hand. Either way
	 * the photo is kept, waiting, so saving the expense keeps the receipt with it.
	 */
	receipt: async ({ request, locals, params }) => {
		const group = await getGroup(locals, params.groupId);
		const { household, me } = await getHousehold(locals);
		const photo = (await request.formData()).get('photo');
		const here = group.memberIds.filter((id) => household.members.some((p) => p.id === id));
		const start = expenseFormValues(here, me.id);
		const [values, kept] = await Promise.all([
			aiConfigured ? readReceipt(photo, start, todayISO()) : Promise.resolve(null),
			keepPendingReceipt(locals, group.id, photo)
		]);
		const receipt = kept ?? '';
		if (!values) return { assist: 'failed' as const, values: { ...start, receipt } };
		return { assist: 'filled' as const, values: { ...values, receipt } };
	}
};
