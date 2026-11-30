import { getGroupBalances, listActivity } from '#lib/features/expenses/expenses.server.js';
import {
	addDueRecurring,
	billsDueCheck,
	listRecurring
} from '#lib/features/expenses/recurring.server.js';
import { workMarkedIds } from '#lib/features/expenses/work.server.js';
import type { GroupContext } from '#lib/data/pages.server.js';
import type { PageServerLoad } from './$types';

export const _read = (async ({ locals, parent, params, cookies }) => {
	// Bills that have come due go in first, so the balance includes them: once a day from this
	// phone (most visits skip straight past).
	const bills = billsDueCheck(cookies) ? addDueRecurring(locals) : Promise.resolve(0);
	// These only need the group's id, so they start now rather than after the group is read.
	const recurring = bills.then(() => listRecurring(locals, params.groupId));
	const activity = bills.then(() => listActivity(locals, params.groupId));
	// Handled below; this just stops an unknown group's 404 leaving them unhandled.
	activity.catch(() => {});
	recurring.catch(() => {});
	const [{ group }] = await Promise.all([
		parent() as Promise<Awaited<ReturnType<typeof parent>> & GroupContext>,
		bills
	]);
	const [{ balances, debts }, activityList, recurringList, work] = await Promise.all([
		getGroupBalances(locals, group),
		activity,
		recurring,
		workMarkedIds(locals)
	]);
	return {
		balances,
		debts,
		activity: activityList,
		recurring: recurringList,
		// Your work marks, for the tag on each row (only yours: nobody else sees them).
		workIds: activityList.flatMap((item) =>
			item.kind === 'expense' && work.has(item.expense.id) ? [item.expense.id] : []
		)
	};
}) satisfies PageServerLoad;
