/**
 * A goal for the year, and what the app makes of it. One goal a person a year: something they'd
 * like, and a small step they do a few times a week. Weeks are what count, not streaks: a week is
 * good when the step was done as often as they said, and a missed one is just a missed one.
 *
 * Pure date sums on 'YYYY-MM-DD' strings, the same on the server and the phone. Weeks start on
 * Monday, as everywhere in the app. The first few days of the year (and the last) belong to weeks
 * that are only partly in it, so those are never marked against anyone.
 */
import { addDays, daysBetween, startOfWeekISO } from '#lib/time.js';

/**
 * Whether goals are out. False, everything works but nothing points to it except a quiet link at
 * the foot of Preferences, for trying it on the live app. True brings the You sheet's row, the
 * New Year offer on Today and the release note. Keep e2e/journeys.spec.ts in step.
 */
export const GOALS_READY: boolean = false;

/** What counts by itself, besides a tap. */
export const COUNTS = ['taps', 'workouts', 'dinners'] as const;
export type Counts = (typeof COUNTS)[number];

export type Answer = 'keep' | 'easier' | 'more';

export interface CheckIn {
	/** The first of the month looked back on. */
	month: string;
	answer: Answer;
	note: string;
}

export interface Saving {
	id: string;
	cents: number;
	on: string;
}

/** One part of a bigger goal (parts.ts). */
export interface Part {
	title: string;
	/** The weekly step while they're on it; empty keeps whatever it was. */
	step: string;
	/** The other steps they had on the go with it. */
	more?: string[];
	doneOn: string | null;
}

/** Something a goal needs (gear.ts). */
export interface Need {
	name: string;
	/** A rough price, or null when there isn't one yet. */
	cents: number | null;
	got: boolean;
}

export const PARTS_MAX = 8;
export const PART_MAX = 60;

export interface Goal {
	id: string;
	year: number;
	title: string;
	why: string;
	step: string;
	/** Other small steps. Any one of them, or the first, counts for the day (stepsOf). */
	moreSteps: string[];
	/** How many times a week, now. */
	times: number;
	/** What that's counted over. */
	per: Per;
	/** Earlier paces, oldest first: `times` for weeks starting before `before`. */
	earlierTimes: { before: string; times: number }[];
	counts: Counts;
	/** Usual days, 0 Sunday to 6 Saturday; empty for any day. */
	weekdays: number[];
	/** 'HH:MM' home time, or null. */
	remindAt: string | null;
	milestone: string;
	milestoneBy: string | null;
	startsOn: string;
	/**
	 * The day the first eye was painted, which is what starts it. Null while it's being got ready
	 * (GetReady.svelte): nothing's asked, reminded or shared until then.
	 */
	paintedOn: string | null;
	/** Mondays of weeks taken off. */
	weeksOff: string[];
	shared: boolean;
	/** The day they got there and painted the Daruma's second eye, or null. */
	reachedOn: string | null;
	/** What they're saving up to, or null (helpers.ts). */
	potCents: number | null;
	/** What a usual night costs, for the money kept tally, or null. */
	keptCents: number | null;
	/** How they'll celebrate. */
	treat: string;
	/** What it breaks down into, in order; empty for most. */
	parts: Part[];
	/** What it needs bought, with rough prices; empty for most. */
	gear: Need[];
	/** Days they said "Not today", the last month of them. Only ever used to go easier. */
	skipped: string[];
	/** The day they last answered the offer to go easier. */
	easedOn: string | null;
	/** Let go, with only its savings pot kept (let_goal_go, 20261231001500). Never shown as a goal. */
	letGo: boolean;
	/** Money put in the pot, or taken out (below zero), newest first. */
	savings: Saving[];
	/** Every day that counts, ticked or done elsewhere in the app. */
	days: string[];
	/** The ones ticked by hand, which can be unticked. */
	ticked: string[];
	checkIns: CheckIn[];
	/** What they're keeping track of, if they are, and where it's been. */
	measure: Measure | null;
	marks: Mark[];
}

/** The one thing they're keeping track of (measure.ts). */
export interface Measure {
	kind: 'number' | 'feeling';
	what: string;
	/** Where they'd like to get to. */
	to: number | null;
}

/** Where it was at on a day. A feeling is 1 to 5. */
export interface Mark {
	id: string;
	on: string;
	value: number;
	note: string;
}

/** A goal someone at home has chosen to share. */
export interface SharedGoal {
	profileId: string;
	year: number;
	title: string;
	step: string;
	times: number;
	per: Per;
	/** Done this week, or month or year when that's how it's counted. */
	done: number;
	/** They got there: both eyes painted. */
	reached: boolean;
}

export const TITLE_MAX = 120;
export const STEP_MAX = 120;
/** Counting the first. */
export const STEPS_MAX = 5;
export const WHY_MAX = 300;
export const MILESTONE_MAX = 160;
export const NOTE_MAX = 500;
export const TREAT_MAX = 120;
/** The most a pot can hold, and the most a usual night can cost. The database holds the same. */
export const POT_MAX_CENTS = 100_000_000;
export const KEPT_MAX_CENTS = 1_000_000;

/** What `times` is counted over. A copy an older version left on the phone only knew weeks. */
export type Per = 'week' | 'month' | 'year';
export const PERS: Per[] = ['week', 'month', 'year'];
export const perOf = (goal: { per?: Per }): Per => goal.per ?? 'week';

const yearOf = (date: string) => Number(date.slice(0, 4));
const monthOf = (date: string) => Number(date.slice(5, 7));
const two = (n: number) => String(n).padStart(2, '0');

/** The year a goal set today is for: next year from December on. */
export const goalYearFor = (today: string) =>
	monthOf(today) === 12 ? yearOf(today) + 1 : yearOf(today);

/** The day a goal set today starts counting. */
export const startFor = (year: number, today: string) =>
	yearOf(today) < year ? `${year}-01-01` : today;

/** The goal to show: this year's while it's going, else the one that's coming. */
export function mainGoal(goals: Goal[], today: string): Goal | null {
	const year = yearOf(today);
	return (
		goals.find((goal) => goal.year === year) ?? goals.find((goal) => goal.year === year + 1) ?? null
	);
}

/**
 * Whether to offer setting one on Today, and for which year: from Boxing Day to the end of
 * January, to anyone without one who hasn't said not this year. The rest of the year it waits in
 * the You sheet.
 */
export function inviteYear(goals: Goal[], declined: number | null, today: string): number | null {
	const day = today.slice(5);
	if (day < '12-26' && day > '01-31') return null;
	const year = goalYearFor(today);
	return declined === year || goals.some((goal) => goal.year === year) ? null : year;
}

/** The first day of the week, month or year `today` is in. */
export function spanStart(per: Per, today: string): string {
	if (per === 'week') return startOfWeekISO(today);
	return per === 'month' ? `${today.slice(0, 7)}-01` : `${today.slice(0, 4)}-01-01`;
}

/** How many times the goal asked for in the week (or month) starting `monday`. */
export function timesIn(goal: Pick<Goal, 'times' | 'earlierTimes'>, monday: string): number {
	return goal.earlierTimes.find((pace) => monday < pace.before)?.times ?? goal.times;
}

/** The earlier paces once `times` changes from this week on. Weeks gone keep what they had. */
export function withNewTimes(
	goal: Pick<Goal, 'times' | 'earlierTimes' | 'startsOn'> & { per?: Per },
	times: number,
	today: string,
	per: Per = perOf(goal)
): Pick<Goal, 'times' | 'earlierTimes' | 'per'> {
	// Counted another way altogether: the old numbers mean nothing now. A year has only the one.
	if (per !== perOf(goal) || per === 'year') return { per, times, earlierTimes: [] };
	const monday = spanStart(per, today);
	const last = goal.earlierTimes.at(-1);
	if (
		times === goal.times ||
		// Nothing's been counted at the old pace yet.
		goal.startsOn >= monday ||
		// Changed twice in a week: the weeks before already have theirs.
		last?.before === monday
	)
		return { per, times, earlierTimes: goal.earlierTimes };
	return {
		per,
		times,
		earlierTimes: [...goal.earlierTimes, { before: monday, times: goal.times }]
	};
}

export interface Week {
	/** Its Monday. */
	monday: string;
	done: number;
	times: number;
	/**
	 * good: as often as they said. some: at least once. none: not at all. off: taken off.
	 * part: only partly in the goal's time and not reached. now: this week, still going.
	 * ahead: not here yet.
	 */
	state: 'good' | 'some' | 'none' | 'off' | 'part' | 'now' | 'ahead';
}

function weekFrom(goal: Goal, monday: string, today: string): Week {
	const sunday = addDays(monday, 6);
	const done = goal.days.filter((day) => day >= monday && day <= sunday).length;
	const times = timesIn(goal, monday);
	const state = (): Week['state'] => {
		if (monday > today) return 'ahead';
		// Counted by the month or year, a week isn't good or bad: only on, off or gone.
		if (perOf(goal) !== 'week')
			return goal.weeksOff.includes(monday) ? 'off' : sunday >= today ? 'now' : 'part';
		if (done >= times) return 'good';
		// They got there: nothing's asked of the weeks from then on.
		if (goal.reachedOn && sunday >= goal.reachedOn)
			return monday > goal.reachedOn ? 'ahead' : 'part';
		if (goal.weeksOff.includes(monday)) return 'off';
		if (sunday >= today) return 'now';
		if (monday < goal.startsOn || yearOf(sunday) > goal.year) return 'part';
		return done ? 'some' : 'none';
	};
	return { monday, done, times, state: state() };
}

export const thisWeek = (goal: Goal, today: string): Week =>
	weekFrom(goal, startOfWeekISO(today), today);

/** How it's going in the week, month or year it's counted by. */
export function progress(goal: Goal, today: string) {
	const per = perOf(goal);
	const from = spanStart(per, today);
	const until = per === 'week' ? addDays(from, 6) : today;
	const done = goal.days.filter((day) => day >= from && day <= until).length;
	const times = timesIn(goal, from);
	return { per, done, times, met: done >= times };
}

/** Its months from the one it starts in, for a goal that isn't counted by the week. */
export function monthsOf(goal: Goal, today: string) {
	const months: { month: string; done: number; times: number; past: boolean; ahead: boolean }[] =
		[];
	for (let at = monthOf(goal.startsOn); at <= 12; at++) {
		const month = `${goal.year}-${two(at)}-01`;
		months.push({
			month,
			done: goal.days.filter((day) => day.slice(0, 7) === month.slice(0, 7)).length,
			times: timesIn(goal, month),
			past: month.slice(0, 7) < today.slice(0, 7),
			ahead: month > today
		});
	}
	return months;
}

/** Every week of the goal's year, from the one it starts in. */
export function weeksOf(goal: Goal, today: string): Week[] {
	const weeks: Week[] = [];
	for (
		let monday = startOfWeekISO(goal.startsOn);
		monday <= `${goal.year}-12-31`;
		monday = addDays(monday, 7)
	)
		weeks.push(weekFrom(goal, monday, today));
	return weeks;
}

/** Weeks that count one way or the other, and how many were good. */
export function tally(weeks: Week[]): { good: number; of: number } {
	const counted = weeks.filter((week) => ['good', 'some', 'none'].includes(week.state));
	return { good: counted.filter((week) => week.state === 'good').length, of: counted.length };
}

/** Every step, first one first. A copy an older version left on the phone has only the one. */
export const stepsOf = (goal: Pick<Goal, 'step' | 'moreSteps'>) => [
	goal.step,
	...(goal.moreSteps ?? [])
];

/** Set, but its first eye isn't painted yet. A copy an older version left on the phone has no say. */
export const gettingReady = (goal: Pick<Goal, 'paintedOn'>) => goal.paintedOn === null;

/** The Daruma's painted eyes: one for starting it, both for getting there. */
export const eyesOf = (goal: Pick<Goal, 'reachedOn' | 'paintedOn'>) =>
	goal.reachedOn ? 2 : gettingReady(goal) ? 0 : 1;

export const hasStarted = (goal: Goal, today: string) =>
	!gettingReady(goal) && goal.startsOn <= today;
export const isOver = (goal: Goal, today: string) => yearOf(today) > goal.year;

/**
 * Whether today is a day for it: a usual day, or with none picked, any day it's still needed. By
 * the month or year that would be every day for months, so it's Sundays (as claim_goal_reminders).
 */
export function isDayFor(goal: Goal, today: string): boolean {
	const week = thisWeek(goal, today);
	if (goal.reachedOn || !hasStarted(goal, today) || isOver(goal, today)) return false;
	if (goal.skipped.includes(today)) return false;
	if (goal.days.includes(today) || week.state === 'off' || progress(goal, today).met) return false;
	const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
	if (!goal.weekdays.length && perOf(goal) !== 'week') return weekday === 0;
	return !goal.weekdays.length || goal.weekdays.includes(weekday);
}

/** How long skips are kept, and how long an answer to the offer keeps it quiet. */
export const SKIPS_KEPT_DAYS = 30;
const QUIET_DAYS = 28;

/**
 * Whether it's been hard to get to, so it's kinder to ask than to keep reminding: three or more
 * "Not today"s in a fortnight that outnumber the times it was done, or two whole weeks gone by
 * without it (someone overwhelmed doesn't stop to tap skip). Not in a week off, nor for a month
 * after they've answered.
 */
export function feelsHeavy(goal: Goal, today: string): boolean {
	if (goal.reachedOn || !hasStarted(goal, today) || isOver(goal, today)) return false;
	if (goal.easedOn && today < addDays(goal.easedOn, QUIET_DAYS)) return false;
	const now = thisWeek(goal, today);
	if (now.state === 'off') return false;
	// Asked about once a week, it takes longer to say no three times.
	const weekly = perOf(goal) === 'week';
	const since = addDays(today, weekly ? -13 : -27);
	const lately = (days: string[]) => days.filter((day) => day >= since && day <= today).length;
	const skips = lately(goal.skipped);
	if (skips >= 3 && skips > lately(goal.days)) return true;
	// Marking where it's at is keeping up with it, ticks or no ticks.
	if (!weekly || lately((goal.marks ?? []).map((mark) => mark.on))) return false;
	const last = weeksOf(goal, today)
		.filter((week) => week.monday < now.monday)
		.slice(-2);
	return !now.done && last.length === 2 && last.every((week) => week.state === 'none');
}

/** The first of the month before the one `today` is in. */
export function lastMonth(today: string): string {
	const month = monthOf(today);
	return month === 1 ? `${yearOf(today) - 1}-12-01` : `${yearOf(today)}-${two(month - 1)}-01`;
}

/**
 * The month waiting to be looked back on, or null: last month, once there's been a fortnight of
 * it. The database's reminder on the 1st uses the same rule (claim_goal_reminders).
 */
export function reviewMonth(goal: Goal, today: string): string | null {
	const month = lastMonth(today);
	if (goal.reachedOn || gettingReady(goal)) return null;
	if (yearOf(today) !== goal.year || yearOf(month) !== goal.year) return null;
	if (goal.startsOn > addDays(`${today.slice(0, 7)}-01`, -14)) return null;
	return goal.checkIns.some((entry) => entry.month === month) ? null : month;
}

export interface Review {
	month: string;
	good: number;
	of: number;
	/** How many were done, for a goal that isn't counted by the week. */
	done?: number;
	/** What we'd do. */
	suggests: Answer;
}

/**
 * A month, and what it suggests. Most weeks good: keep going (trying for more is theirs to pick,
 * never pushed). Under half: make it easier, because a goal that's missed most weeks is too big,
 * not a person who's too slack.
 */
export function review(goal: Goal, month: string, today: string): Review {
	if (perOf(goal) !== 'week') {
		const months = monthsOf(goal, today);
		const { done = 0, times = 0 } = months.find((entry) => entry.month === month) ?? {};
		// By the year it's the pace so far that says, and only once there should be one or two.
		const part = Number(month.slice(5, 7)) / 12;
		const sofar = goal.days.filter((day) => day.slice(0, 7) <= month.slice(0, 7)).length;
		const behind =
			perOf(goal) === 'month' ? done * 2 < times : sofar * 2 < Math.floor(goal.times * part);
		return { month, good: 0, of: 0, done, suggests: behind ? 'easier' : 'keep' };
	}
	const { good, of } = tally(
		weeksOf(goal, today).filter((week) => week.monday.slice(0, 7) === month.slice(0, 7))
	);
	return { month, good, of, suggests: of > 0 && good * 2 < of ? 'easier' : 'keep' };
}

/** The pace an answer sets. */
export function timesAfter(times: number, answer: Answer, per: Per = 'week'): number {
	if (per === 'year') {
		if (answer === 'easier') return Math.max(1, Math.floor(times * 0.75));
		return answer === 'more' ? Math.min(366, Math.ceil(times * 1.25)) : times;
	}
	if (answer === 'easier') return Math.max(1, times - 1);
	if (answer === 'more') return Math.min(7, times + 1);
	return times;
}

/**
 * The end of the stretch to plan for: this quarter's last day, or the next one's when there are
 * under four weeks left in it.
 */
export function milestoneDate(from: string): string {
	const quarter = Math.ceil(monthOf(from) / 3);
	const end = (q: number) => `${yearOf(from)}-${['03-31', '06-30', '09-30', '12-31'][q - 1]}`;
	return quarter < 4 && daysBetween(from, end(quarter)) < 28 ? end(quarter + 1) : end(quarter);
}

/** Whether the stop they were heading for has come, so it's time to pick the next. */
export const milestoneDue = (goal: Goal, today: string) =>
	!goal.milestoneBy || goal.milestoneBy < today;
