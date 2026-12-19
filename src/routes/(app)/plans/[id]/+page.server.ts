import { fail } from '@sveltejs/kit';
import { listFriends } from '#lib/features/friends/friends.server.js';
import {
	addFriendFromPlan,
	inviteFriend,
	listGuests,
	respond,
	uninviteHome
} from '#lib/features/plans/plan-invites.server.js';
import { getPlan, revealPlan, unwrapPlan } from '#lib/features/plans/plans.server.js';
import {
	addBringItem,
	claimBringItem,
	listBringItems,
	removeBringItem
} from '#lib/features/plans/plan-bring.server.js';
import {
	removePlanPhoto,
	savePlanPhoto,
	ticketFromForm
} from '#lib/features/plans/plan-photos.server.js';
import { completeTask, listPlanTasks, reopenTask } from '#lib/features/tasks/tasks.server.js';
import { routesConfigured } from '#lib/features/plans/routes.server.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

export const _read = (async ({ locals, params }) => {
	const [plan, guests, friends, bring, tasks] = await Promise.all([
		getPlan(locals, params.id),
		listGuests(locals, params.id),
		listFriends(locals),
		listBringItems(locals, params.id),
		listPlanTasks(locals, params.id)
	]);
	// Friends whose homes this plan could still invite (your own plans; not one day of a repeating
	// calendar event, nor an Only me event, which is never shared).
	const invited = new Set((plan.guestHomes ?? []).map((home) => home.name));
	const invitable =
		plan.invitedBy || plan.calendar?.repeats || plan.calendar?.onlyYou || plan.surprise?.hidden
			? []
			: friends.filter((friend) => friend.homeName && !invited.has(friend.homeName));
	// Leave by needs the drive worked out (Google Routes); sample mode makes one up.
	const leaveBy = routesConfigured || !locals.supabase;
	return { plan, guests, invitable, bring, tasks, leaveBy, today: todayISO() };
}) satisfies PageServerLoad;

const field = async (request: Request, name: string) =>
	String((await request.formData()).get(name) ?? '');

/** Answering, inviting friends' homes, and adding someone you went with as a friend. */
export const actions: Actions = {
	respond: async ({ request, locals, params }) => {
		await respond(locals, params.id, await field(request, 'answer'));
	},

	invite: async ({ request, locals, params }) => {
		const { message } = await inviteFriend(locals, params.id, await field(request, 'friend'));
		if (message) return fail(400, { message });
	},

	uninvite: async ({ request, locals, params }) => {
		const { message } = await uninviteHome(locals, params.id, await field(request, 'home'));
		if (message) return fail(400, { message });
	},

	/** The planner's Reveal now. */
	reveal: async ({ locals, params }) => {
		if (!(await revealPlan(locals, params.id)))
			return fail(400, { message: 'That surprise can’t be revealed yet.' });
	},

	/** Unwrap it: the surprise's moment, once it's time. */
	unwrap: async ({ locals, params }) => {
		if (!(await unwrapPlan(locals, params.id)))
			return fail(400, { message: 'Not yet. It reveals itself when it’s time.' });
		return { unwrapped: true };
	},

	bringAdd: async ({ request, locals, params }) => {
		const form = await request.formData();
		const { message } = await addBringItem(
			locals,
			params.id,
			String(form.get('label') ?? ''),
			form.get('mine') === 'yes'
		);
		if (message) return fail(400, { bringMessage: message });
	},

	bringClaim: async ({ request, locals }) => {
		const form = await request.formData();
		const { message } = await claimBringItem(
			locals,
			String(form.get('item') ?? ''),
			form.get('claim') === 'yes'
		);
		if (message) return fail(400, { bringMessage: message });
	},

	bringRemove: async ({ request, locals }) => {
		await removeBringItem(locals, await field(request, 'item'));
	},

	/** Keeps a ticket's screenshot with the plan, to show at the door. */
	ticketAdd: async ({ request, locals, params }) => {
		const { ticket, problem } = ticketFromForm(await request.formData());
		if (!ticket || problem) return fail(400, { ticketMessage: problem ?? 'Choose a screenshot.' });
		await savePlanPhoto(locals, params.id, ticket, 'ticket');
	},

	ticketRemove: async ({ locals, params }) => {
		await removePlanPhoto(locals, params.id, 'ticket');
	},

	/** Ticking off the plan's reply reminder (or un-ticking it). */
	taskDone: async ({ request, locals }) => {
		const form = await request.formData();
		const id = String(form.get('taskId') ?? '');
		if (form.get('done') === 'true') await completeTask(locals, id);
		else await reopenTask(locals, id);
	},

	addFriend: async ({ request, locals, params }) => {
		const { message } = await addFriendFromPlan(locals, params.id, await field(request, 'person'));
		if (message) return fail(400, { message });
		return { added: true };
	}
};
