import { createTask } from '#lib/features/tasks/tasks.server.js';
import { myId } from '#lib/features/household/household.server.js';
import { isValidDateISO } from '#lib/time.js';
import { addBringItem } from './plan-bring.server.js';
import { savePlanPhoto, ticketFromForm } from './plan-photos.server.js';
import { createPlan, parsePlanForm } from './plans.server.js';
import { BRING_LABEL_MAX } from './bring.js';
import { MORE_PLANS_MAX } from './quick.server.js';
import type { PlanInput } from './plan-input.js';

/**
 * "From the invite": what the form's tray sends when a plan was read from an invite, saved with
 * the plan it was read with. Each is a switch the person left on:
 *   replyBy     a reminder to reply, a task for you due that day, shown on the plan
 *   inviteNote  lines added to the plan's notes ("Smart casual")
 *   bring       what you were asked to bring, on the plan's bring list as yours
 *   ticketData  the screenshot, kept as the plan's ticket
 *   morePlan    the invite's other plans (JSON form values), added alongside
 */

/** The invite's notes added to the plan's own, before it's saved (no line twice). */
export function withInviteNotes(input: PlanInput, form: FormData): PlanInput {
	const lines = form
		.getAll('inviteNote')
		.map((line) => String(line).trim().slice(0, 80))
		.filter((line) => line && !input.notes.includes(line));
	if (!lines.length) return input;
	return { ...input, notes: [input.notes, ...lines].filter(Boolean).join('\n').slice(0, 2000) };
}

/** After the plan is saved: the reminder, bring list, ticket and other plans. */
export async function saveFromInvite(
	locals: App.Locals,
	planId: string,
	input: PlanInput,
	form: FormData
) {
	const surprise = Boolean(input.surprise);
	const work: Promise<unknown>[] = [];

	const replyBy = String(form.get('replyBy') ?? '');
	if (isValidDateISO(replyBy)) {
		work.push(
			createTask(
				locals,
				{
					// A surprise's name stays with its planner: the reminder only says it's a reply.
					title: surprise ? 'Reply to the invite' : `Reply about ${input.title}`.slice(0, 160),
					assigneeId: myId(locals),
					dueOn: replyBy,
					repeat: 'none',
					remindAt: null,
					notes: ''
				},
				planId
			)
		);
	}

	// Who brings what shows to everyone on the plan, so a hidden surprise keeps none.
	if (!surprise) {
		const items = form
			.getAll('bring')
			.map((item) => String(item).trim().slice(0, BRING_LABEL_MAX))
			.filter(Boolean)
			.slice(0, 8);
		// One at a time, so they keep the invite's order.
		work.push(
			(async () => {
				for (const item of items) await addBringItem(locals, planId, item, true);
			})()
		);
	}

	const { ticket, problem } = ticketFromForm(form);
	if (ticket && !problem) work.push(savePlanPhoto(locals, planId, ticket, 'ticket'));

	for (const json of form.getAll('morePlan').slice(0, MORE_PLANS_MAX)) {
		const more = moreInput(String(json));
		if (more) work.push(createPlan(locals, more, null));
	}

	// One failing (a ticket too big, say) shouldn't lose the rest, or the plan already saved.
	const results = await Promise.allSettled(work);
	for (const result of results)
		if (result.status === 'rejected') console.error('[plans] from the invite', result.reason);
}

/** One of the invite's other plans, checked as if it were typed into the form. */
function moreInput(json: string): PlanInput | null {
	let values: Record<string, unknown>;
	try {
		values = JSON.parse(json);
	} catch {
		return null;
	}
	if (!values || typeof values !== 'object') return null;
	const form = new FormData();
	for (const key of ['title', 'date', 'startTime', 'endTime', 'location', 'notes', 'vibe'])
		form.set(key, String(values[key] ?? ''));
	if (values.allDay) form.set('allDay', 'on');
	const { input, valid } = parsePlanForm(form);
	return valid && input ? { ...input, surprise: null } : null;
}
