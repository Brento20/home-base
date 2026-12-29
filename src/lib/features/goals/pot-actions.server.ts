import { fail, type RequestEvent } from '@sveltejs/kit';
import { parseMoney } from '#lib/features/expenses/money.js';
import { POT_MAX_CENTS } from './goal.js';
import { removeSaving, saveUp } from './goals.server.js';

/** What GoalMoney's forms do, for both pages it's on: a goal's own, and a pot kept from one. */

type Event = Pick<RequestEvent, 'request' | 'locals'>;

/** Money into the savings pot, or out of it. */
export async function saveUpAction({ request, locals }: Event) {
	const form = await request.formData();
	const cents = parseMoney(String(form.get('amount') ?? ''));
	if (!cents || cents > POT_MAX_CENTS) return fail(400, { savings: 'How much?' });
	const problem = await saveUp(
		locals,
		String(form.get('goalId') ?? ''),
		form.get('way') === 'out' ? -cents : cents
	);
	if (problem) return fail(400, { savings: problem });
}

export async function unsaveAction({ request, locals }: Event) {
	const form = await request.formData();
	await removeSaving(locals, String(form.get('goalId') ?? ''), String(form.get('entry') ?? ''));
}
