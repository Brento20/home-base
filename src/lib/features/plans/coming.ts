import { todayISO, zonedParts } from '#lib/time.js';
import type { Plan } from '#lib/types.js';

/** How many plans the Plans list shows before "Show later plans". */
export const PLANS_PAGE = 12;

/** Leaves out plans another home invited you to that you've said you're not going to. */
export const plansYoureIn = (plans: Plan[]) =>
	plans.filter((plan) => !(plan.invitedBy && plan.myResponse === 'not_going'));

/**
 * What's still on, soonest first: an all-day plan counts for its whole day, a timed plan
 * until it ends (or 30 minutes after it starts when it has no end time).
 */
export function pickComingUp(plans: Plan[], count: number, now = new Date()): Plan[] {
	const today = todayISO(now);
	return plans
		.filter((plan) => {
			if (plan.allDay) return zonedParts(new Date(plan.startsAt)).date >= today;
			const finishes = plan.endsAt
				? new Date(plan.endsAt).getTime()
				: new Date(plan.startsAt).getTime() + 30 * 60_000;
			return finishes >= now.getTime();
		})
		.slice(0, count);
}
