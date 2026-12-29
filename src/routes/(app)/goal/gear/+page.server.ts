import { error, redirect } from '@sveltejs/kit';
import { canSetPot, costOf, parseGear } from '#lib/features/goals/gear.js';
import { findGear } from '#lib/features/goals/gear.server.js';
import { mainGoal } from '#lib/features/goals/goal.js';
import { myGoals, setGear } from '#lib/features/goals/goals.server.js';
import { addToListNamed, parseListName } from '#lib/features/lists/lists.server.js';
import { aiConfigured } from '#lib/server/ai.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

async function goalFor(locals: App.Locals, url: URL) {
	const goals = await myGoals(locals);
	const year = Number(url.searchParams.get('year'));
	return year ? goals.find((entry) => entry.year === year) : mainGoal(goals, todayISO());
}

/** What a goal needs: the one that's on, or with ?year= another year's. */
export const _read = (async ({ locals, url }) => {
	const goal = await goalFor(locals, url);
	if (!goal) redirect(303, '/goal');
	return { goal };
}) satisfies PageServerLoad;

export const actions: Actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const id = String(form.get('goalId') ?? '');
		const goal = (await myGoals(locals)).find((entry) => entry.id === id);
		if (!goal) error(404, 'That goal isn’t here any more.');
		const gear = parseGear(form);
		const cost = costOf(gear);
		// Only when they left the switch on: the pot's target is theirs to set.
		const pot = form.get('pot') === 'on' && canSetPot(goal, cost) ? cost : null;
		await setGear(locals, id, gear, pot);
		// Everyone at home sees Lists, so only when they say so, under the name they gave it.
		const things = gear.filter((need) => !need.got).map((need) => need.name);
		if (form.get('toList') === 'on' && things.length) {
			const { name, valid } = parseListName(form);
			const list = await addToListNamed(locals, valid ? name : 'Things to get', things);
			// Still on the goal, with the way to the list: they may be halfway through setting it up.
			redirect(303, `/goal?year=${goal.year}&list=${encodeURIComponent(list)}`);
		}
		redirect(303, `/goal?year=${goal.year}`);
	},

	/** The AI helper. The goal's read here rather than taken from the page. */
	suggest: async ({ locals, url }) => {
		const goal = aiConfigured ? await goalFor(locals, url) : null;
		const found = goal && (await findGear(goal.title, locals.home));
		if (!found) return { assist: 'failed' as const };
		return { assist: 'filled' as const, found };
	}
};
