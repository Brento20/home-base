/**
 * How a goal reads: the lines on its card, its page, Home and the notification. Kind, and about
 * what's next: a missed week is never told off, and nothing here counts streaks.
 */
import { addDays, daysBetween, formatDayLabel, startOfWeekISO } from '#lib/time.js';
import {
	feelsHeavy,
	gettingReady,
	hasStarted,
	perOf,
	progress,
	reviewMonth,
	thisWeek,
	weeksOf,
	type Goal,
	type Per,
	type Review
} from './goal.js';

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
/** Monday first, as the app's weeks run. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];
export const monthName = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1];

/** "the end of March" */
export const endOf = (date: string) => `the end of ${monthName(date)}`;

/** "twice a week", "once a month", "24 times in the year" */
export function howOften(times: number, per: Per = 'week'): string {
	if (per === 'week' && times === 7) return 'every day';
	const often = times === 1 ? 'once' : times === 2 ? 'twice' : `${times} times`;
	return `${often} ${per === 'year' ? 'in the year' : `a ${per}`}`;
}

/** "Mon, Wed and Fri", or an empty string for any day. */
export function daysLine(weekdays: number[]): string {
	const names = WEEK_ORDER.filter((day) => weekdays.includes(day)).map((day) => DAY_NAMES[day]);
	return names.length > 1
		? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
		: (names[0] ?? '');
}

/** "1 of 3 this week", or "3 planned" */
export const countLine = (done: number, times: number, per: Per = 'week') =>
	// Never "0 of 3": a week that hasn't started isn't a score.
	!done
		? `${times} planned`
		: done > times
			? `${done} this ${per}, ${times} planned`
			: `${done} of ${times} this ${per}`;

/** Its row on Tasks and Plans. */
export function rowLine(goal: Goal, today: string): string {
	if (goal.reachedOn) return 'You got there';
	if (gettingReady(goal)) return 'Ready when you are';
	if (!hasStarted(goal, today)) return `Starts ${formatDayLabel(goal.startsOn, today)}`;
	if (feelsHeavy(goal, today)) return 'Still for you?';
	const month = reviewMonth(goal, today);
	if (month) return `How was ${monthName(month)}?`;
	const now = progress(goal, today);
	return `${goal.step} · ${countLine(now.done, now.times, now.per)}`;
}

/** Where the week is, in a sentence or two. */
export function weekLine(goal: Goal, today: string): string {
	if (gettingReady(goal)) return 'Paint the first eye to begin.';
	if (!hasStarted(goal, today))
		return `Starts ${formatDayLabel(goal.startsOn, today)}. Nothing to do till then.`;
	const week = thisWeek(goal, today);
	if (week.state === 'off') return 'A week off. It won’t count either way.';
	const now = progress(goal, today);
	const left = now.times - now.done;
	if (left < 0) return 'More than you planned. Nice.';
	if (left === 0)
		return now.per === 'year'
			? `That’s all ${now.times}. Anything else is a bonus.`
			: `That’s your ${now.per} done. Anything else is a bonus.`;

	if (goal.skipped.includes(today) && !goal.days.includes(today))
		return 'Skipped for today, and that’s fine.';
	// A long way to go is no help to hear: what's done, then the next one.
	if (now.per === 'year')
		return now.done
			? `${now.done} so far. The next one’s whenever suits.`
			: 'The first one’s whenever suits.';
	if (now.per === 'month') return moreLine(left, now.done, 'month');

	const sunday = addDays(week.monday, 6);
	const doneToday = goal.days.includes(today);
	const days = daysBetween(today, sunday) + (doneToday ? 0 : 1);
	if (left > days)
		return week.done
			? 'Not every one this week, and that’s fine. Any you do still counts.'
			: 'Even one counts this week. If not, there’s next week.';
	// Right after a missed week, the only thing that matters is this one.
	const before = weeksOf(goal, today).find((entry) => entry.monday === addDays(week.monday, -7));
	if (!week.done && before && before.state === 'none') return 'New week, fresh start.';
	// No countdown: how many are left, not how long they've got.
	return moreLine(left, week.done, 'week');
}

function moreLine(left: number, done: number, per: Per): string {
	const more = NUMBERS[left][0].toUpperCase() + NUMBERS[left].slice(1);
	return `${more}${done ? ' more' : ''} this ${per}, whenever suits.`;
}

/** "You had 3 good weeks out of 4." */
export function reviewLine({ good, of, done }: Review): string {
	if (done !== undefined)
		return done
			? `You did it ${done === 1 ? 'once' : done === 2 ? 'twice' : `${done} times`}.`
			: 'A quiet one, and that’s fine.';
	if (!of) return 'No full weeks to go on yet.';
	if (good === of) return of === 1 ? 'A good week.' : `Every week was a good one, all ${of}.`;
	if (!good)
		return 'No full weeks this time. That says the goal’s too big, not that you’re too slack.';
	if (good * 2 < of)
		return `${good} good ${good === 1 ? 'week' : 'weeks'}. Smaller might suit you better.`;
	return `${good} good ${good === 1 ? 'week' : 'weeks'} out of ${of}.`;
}

/** The year so far. With no full weeks it counts what was done, never "0 out of 51". */
export function yearLine(goal: Goal, { good, of }: { good: number; of: number }): string {
	if (goal.reachedOn && goal.days.length)
		return goal.days.length === 1
			? 'Done once on the way'
			: `Done ${goal.days.length} times on the way`;
	// Out of how many only while it's a nice thing to hear.
	if (good && good * 2 >= of) return `${good} good ${good === 1 ? 'week' : 'weeks'} out of ${of}`;
	const times = goal.days.length;
	return times
		? `Done ${times === 1 ? 'once' : `${times} times`}`
		: perOf(goal) === 'week'
			? 'A dot for every week, filled in as you go'
			: 'A dot for every time, as you go';
}

/** "4 nights your way this month": only ever what was done. Null when there's nothing yet. */
export function monthLine(goal: Goal, today: string): string | null {
	const month = today.slice(0, 7);
	const done = goal.days.filter((day) => day.startsWith(month) && day <= today).length;
	return done ? `${done} ${done === 1 ? 'night' : 'nights'} your way this month.` : null;
}

/** The first day that can still be ticked: this week's Monday, or last week's when it isn't counted by the week. */
export const tickableFrom = (goal: Goal, today: string) =>
	addDays(startOfWeekISO(today), perOf(goal) === 'week' ? 0 : -7);

/** Whether a day can still be ticked or unticked. */
export const canTick = (goal: Goal, day: string, today: string) =>
	!gettingReady(goal) &&
	day <= today &&
	day >= goal.startsOn &&
	day >= tickableFrom(goal, today) &&
	Number(day.slice(0, 4)) === goal.year;
