import { formatClock, formatDayLabel, todayISO, zonedParts } from '#lib/time.js';
import type { Plan } from '#lib/types.js';

/** "7:00 pm", "7:00 pm – 11:00 pm", "9:00 pm – 6:00 am" (overnight) or "All day". */
export function describePlanTime(plan: Plan) {
	if (plan.allDay) {
		if (!plan.endsAt) return 'All day';
		// Multi-day: endsAt is the midnight after the last day.
		const last = new Date(new Date(plan.endsAt).getTime() - 1);
		return `All day until ${formatDayLabel(zonedParts(last).date)}`;
	}
	const start = formatClock(new Date(plan.startsAt));
	return plan.endsAt ? `${start} – ${formatClock(new Date(plan.endsAt))}` : start;
}

/** For Today's card: "7:00 pm" today, "Tomorrow · 9:00 am", "Saturday · All day". */
export function describePlanWhen(plan: Plan, today = todayISO()) {
	const day = zonedParts(new Date(plan.startsAt)).date;
	const time = plan.allDay ? 'All day' : formatClock(new Date(plan.startsAt));
	return day === today ? time : `${formatDayLabel(day, today)} · ${time}`;
}

export function planDay(plan: Plan) {
	return zonedParts(new Date(plan.startsAt)).date;
}

/** Plans grouped under day headings, in order. */
export function groupPlansByDay(plans: Plan[], today = todayISO()) {
	const groups: { day: string; label: string; plans: Plan[] }[] = [];
	for (const plan of plans) {
		const day = planDay(plan);
		let group = groups.at(-1);
		if (!group || group.day !== day) {
			group = { day, label: formatDayLabel(day, today), plans: [] };
			groups.push(group);
		}
		group.plans.push(plan);
	}
	return groups;
}

/** When a surprise reveals itself: "at 5:00 pm", "tomorrow at 6:00 pm", "Friday at 6:00 pm". */
export function describeReveal(revealAt: string, today = todayISO()) {
	const instant = new Date(revealAt);
	const day = zonedParts(instant).date;
	const clock = formatClock(instant);
	if (day === today) return `at ${clock}`;
	const label = formatDayLabel(day, today);
	return `${label === 'Tomorrow' ? 'tomorrow' : label} at ${clock}`;
}

/** How long until it reveals itself, while it's under a day: "In 3 hours, 12 minutes". */
export function describeTimeLeft(revealAt: string, now = new Date()) {
	const minutes = Math.ceil((new Date(revealAt).getTime() - now.getTime()) / 60_000);
	if (minutes <= 0 || minutes >= 24 * 60) return null;
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	const hourText = hours ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : '';
	const minuteText = rest ? `${rest} ${rest === 1 ? 'minute' : 'minutes'}` : '';
	return `In ${[hourText, minuteText].filter(Boolean).join(', ')}`;
}
