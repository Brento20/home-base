import type { Cookies } from '@sveltejs/kit';
import { error } from '@sveltejs/kit';
import { getHouseholdId, myId } from '#lib/features/household/household.server.js';
import { myWorkouts } from '#lib/features/training/training.server.js';
import { dbError } from '#lib/server/db.js';
import { sampleProfiles, sampleTasks } from '#lib/server/sample-data.js';
import { addDays, todayISO, zonedParts } from '#lib/time.js';
import type { GoalInput } from './form.js';
import {
	gettingReady,
	goalYearFor,
	hasStarted,
	isOver,
	milestoneDate,
	milestoneDue,
	progress,
	reviewMonth,
	SKIPS_KEPT_DAYS,
	startFor,
	thisWeek,
	timesAfter,
	withNewTimes,
	type Answer,
	type CheckIn,
	type Goal,
	type Mark,
	type Saving,
	type SharedGoal
} from './goal.js';
import { potOf } from './helpers.js';
import { finishPart } from './parts.js';
import { canTick } from './words.js';

/**
 * Goals for the year, in the database (20261231001200_goals.sql) or in memory in sample mode.
 * Only their owner can read them; what a housemate sees of a shared one comes from home_goals.
 */

interface GoalRow {
	id: string;
	year: number;
	title: string;
	why: string;
	step: string;
	times: number;
	per?: Goal['per'];
	earlier_times: Goal['earlierTimes'];
	counts: Goal['counts'];
	weekdays: number[];
	remind_at: string | null;
	milestone: string;
	milestone_by: string | null;
	starts_on: string;
	painted_on: string | null;
	weeks_off: string[];
	shared: boolean;
	reached_on: string | null;
	pot_cents: number | null;
	kept_cents: number | null;
	treat: string;
	let_go_at: string | null;
	skipped_on: string[];
	eased_on: string | null;
	parts: Goal['parts'];
	more_steps: string[];
	gear: Goal['gear'];
	savings: Saving[];
	days: string[];
	ticked: string[];
	check_ins: CheckIn[];
	measure?: Goal['measure'];
	marks?: Goal['marks'];
}

const toGoal = (row: GoalRow): Goal => ({
	id: row.id,
	year: row.year,
	title: row.title,
	why: row.why,
	step: row.step,
	times: row.times,
	per: row.per ?? 'week',
	earlierTimes: row.earlier_times,
	counts: row.counts,
	weekdays: row.weekdays,
	remindAt: row.remind_at?.slice(0, 5) ?? null,
	milestone: row.milestone,
	milestoneBy: row.milestone_by,
	startsOn: row.starts_on,
	paintedOn: row.painted_on,
	weeksOff: row.weeks_off,
	shared: row.shared,
	reachedOn: row.reached_on,
	potCents: row.pot_cents,
	keptCents: row.kept_cents,
	treat: row.treat,
	letGo: Boolean(row.let_go_at),
	skipped: row.skipped_on,
	easedOn: row.eased_on,
	parts: row.parts,
	moreSteps: row.more_steps ?? [],
	gear: row.gear,
	savings: row.savings,
	days: row.days,
	ticked: row.ticked,
	checkIns: row.check_ins,
	measure: row.measure ?? null,
	marks: row.marks ?? []
});

/** Sample mode's goals (the first sample person's), without the days counted from elsewhere. */
const sampleGoals: Goal[] = [];

/** Sample mode's version of goal_done_days. */
async function withSampleDays(locals: App.Locals, goal: Goal): Promise<Goal> {
	const me = sampleProfiles[0].id;
	const found = new Set(goal.ticked);
	const dayOf = (at: string) => zonedParts(new Date(at)).date;
	if (goal.counts === 'workouts')
		for (const workout of await myWorkouts(locals, 400)) found.add(dayOf(workout.startedAt));
	if (goal.counts === 'dinners')
		for (const task of sampleTasks)
			if (task.recipe && task.completedAt && (task.assigneeId ?? task.completedBy) === me)
				found.add(task.dueOn ?? dayOf(task.completedAt));
	const days = [...found]
		.filter((day) => day >= goal.startsOn && Number(day.slice(0, 4)) === goal.year)
		.sort();
	return { ...goal, ticked: [...goal.ticked].sort(), days };
}

/** Your goals, newest year first, and the savings pots left from ones you let go. */
async function goalsAndPots(locals: App.Locals): Promise<Goal[]> {
	if (!locals.supabase)
		return Promise.all(
			[...sampleGoals].sort((a, b) => b.year - a.year).map((goal) => withSampleDays(locals, goal))
		);
	const { data, error: problem } = await locals.supabase.rpc('my_goals');
	if (problem) dbError(problem);
	return ((data ?? []) as GoalRow[]).map(toGoal);
}

/** All your goals, newest year first. */
export const myGoals = async (locals: App.Locals) =>
	(await goalsAndPots(locals)).filter((goal) => !goal.letGo);

/** Savings pots whose goal was let go. */
export const myPots = async (locals: App.Locals) =>
	(await goalsAndPots(locals)).filter((goal) => goal.letGo);

async function getGoal(locals: App.Locals, id: string, orPot = false): Promise<Goal> {
	const goal = (await goalsAndPots(locals)).find(
		(entry) => entry.id === id && (orPot || !entry.letGo)
	);
	if (!goal) error(404, 'That goal isn’t here any more.');
	return goal;
}

/** The year someone said "Not this year" to on this phone, so Today stops asking. */
const DECLINED_COOKIE = 'hb_goal_no';

export function declineGoal(cookies: Cookies, year = goalYearFor(todayISO())) {
	cookies.set(DECLINED_COOKIE, String(year), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: 60 * 60 * 24 * 60
	});
}

/** For Today and Money: your goals, pots, and whether you've said no. Never why Today can't open. */
export async function goalsForToday(locals: App.Locals, cookies: Cookies) {
	const declined = Number(cookies.get(DECLINED_COOKIE)) || null;
	try {
		const all = await goalsAndPots(locals);
		return {
			goals: all.filter((goal) => !goal.letGo),
			pots: all.filter((goal) => goal.letGo),
			declined
		};
	} catch (problem) {
		console.error('[goals] today', problem);
		return null;
	}
}

/** What the people you live with have shared, you included. Home does without if it can't be read. */
export async function homeGoals(locals: App.Locals): Promise<SharedGoal[]> {
	if (!locals.supabase) {
		const today = todayISO();
		return (await myGoals(locals))
			.filter(
				(goal) => goal.shared && !gettingReady(goal) && goal.year >= Number(today.slice(0, 4))
			)
			.slice(-1)
			.map((goal) => ({
				profileId: myId(locals),
				year: goal.year,
				title: goal.title,
				step: goal.step,
				times: goal.times,
				per: goal.per,
				done: progress(goal, today).done,
				reached: Boolean(goal.reachedOn)
			}));
	}
	const { data, error: problem } = await locals.supabase.rpc('home_goals', {
		target_household: await getHouseholdId(locals)
	});
	if (problem) {
		console.error('[goals] home', problem);
		return [];
	}
	return (data as ({ profile_id: string } & Omit<SharedGoal, 'profileId'>)[]).map(
		({ profile_id, ...rest }) => ({ profileId: profile_id, ...rest })
	);
}

const columns = (input: GoalInput) => ({
	title: input.title,
	why: input.why,
	step: input.step,
	more_steps: input.moreSteps,
	times: input.times,
	per: input.per,
	counts: input.counts,
	weekdays: input.weekdays,
	remind_at: input.remindAt,
	milestone: input.milestone,
	treat: input.treat,
	pot_cents: input.potCents,
	kept_cents: input.keptCents,
	parts: input.parts,
	shared: input.shared
});

/**
 * A new one, for this year or from December for next, with its eyes still blank: `paintGoal` starts
 * it. Says why when there's already one.
 */
export async function createGoal(locals: App.Locals, input: GoalInput): Promise<string | null> {
	const today = todayISO();
	const year = goalYearFor(today);
	const startsOn = startFor(year, today);
	const milestoneBy = input.milestone ? milestoneDate(startsOn) : null;
	const already = `You’ve already got a goal for ${year}. Change that one instead.`;
	if (!locals.supabase) {
		if (sampleGoals.some((goal) => goal.year === year && !goal.letGo)) return already;
		sampleGoals.push({
			...input,
			id: crypto.randomUUID(),
			year,
			startsOn,
			paintedOn: null,
			milestoneBy,
			earlierTimes: [],
			weeksOff: [],
			reachedOn: null,
			letGo: false,
			skipped: [],
			easedOn: null,
			gear: [],
			savings: [],
			days: [],
			ticked: [],
			checkIns: [],
			measure: null,
			marks: []
		});
		return null;
	}
	const { error: problem } = await locals.supabase.from('goals').insert({
		...columns(input),
		year,
		starts_on: startsOn,
		// Said out loud: left out, the database takes it as painted today.
		painted_on: null,
		milestone_by: milestoneBy
	});
	if (problem?.code === '23505') return already;
	if (problem) dbError(problem);
	return null;
}

type Change = Partial<
	GoalInput &
		Pick<
			Goal,
			| 'times'
			| 'earlierTimes'
			| 'milestoneBy'
			| 'startsOn'
			| 'paintedOn'
			| 'weeksOff'
			| 'reachedOn'
			| 'skipped'
			| 'easedOn'
			| 'gear'
			| 'measure'
		> & {
			/** Set to today, it holds back today's reminder (claim_goal_reminders). */
			remindedOn: string | null;
		}
>;

const COLUMN: Record<string, string> = {
	earlierTimes: 'earlier_times',
	moreSteps: 'more_steps',
	milestoneBy: 'milestone_by',
	startsOn: 'starts_on',
	paintedOn: 'painted_on',
	weeksOff: 'weeks_off',
	remindAt: 'remind_at',
	reachedOn: 'reached_on',
	skipped: 'skipped_on',
	easedOn: 'eased_on',
	remindedOn: 'reminded_on',
	potCents: 'pot_cents',
	keptCents: 'kept_cents'
};

async function changeGoal(locals: App.Locals, id: string, change: Change) {
	if (!locals.supabase) {
		const goal = sampleGoals.find((entry) => entry.id === id);
		if (goal) Object.assign(goal, change);
		return;
	}
	const { data, error: problem } = await locals.supabase
		.from('goals')
		.update(
			Object.fromEntries(Object.entries(change).map(([key, value]) => [COLUMN[key] ?? key, value]))
		)
		.eq('id', id)
		.select('id');
	if (problem) dbError(problem);
	if (!data?.length) error(404, 'That goal isn’t here any more.');
}

/**
 * The first eye: the goal starts now, or on New Year's Day when it's for the year coming. Days
 * spent getting it ready don't count, so the start moves up to today.
 */
export async function paintGoal(locals: App.Locals, id: string) {
	const goal = await getGoal(locals, id);
	// Twice, or on another phone: once is enough.
	if (!gettingReady(goal)) return;
	const today = todayISO();
	if (isOver(goal, today)) error(400, 'That year’s been and gone. Set a new one instead.');
	const startsOn = startFor(goal.year, today);
	await changeGoal(locals, id, {
		paintedOn: today,
		startsOn,
		earlierTimes: [],
		milestoneBy: goal.milestone ? milestoneDate(startsOn) : null
	});
}

export async function updateGoal(locals: App.Locals, id: string, input: GoalInput) {
	const goal = await getGoal(locals, id);
	const today = todayISO();
	const from = today > goal.startsOn ? today : goal.startsOn;
	const newStop = input.milestone !== goal.milestone && milestoneDue(goal, today);
	await changeGoal(locals, id, {
		...input,
		...withNewTimes(goal, input.times, today, input.per),
		milestoneBy: !input.milestone ? null : newStop ? milestoneDate(from) : goal.milestoneBy
	});
}

/** A part done, or not after all; the goal's step moves with it. `title` guards against an old page. */
export async function tickPart(
	locals: App.Locals,
	id: string,
	{ index, title, done }: { index: number; title: string; done: boolean }
) {
	const goal = await getGoal(locals, id);
	if (goal.parts[index]?.title !== title) error(409, 'That’s changed since. Have another look.');
	await changeGoal(locals, id, finishPart(goal, index, done ? todayISO() : null));
}

/** What it needs, and its savings pot's target when they asked for that to follow. */
export async function setGear(
	locals: App.Locals,
	id: string,
	gear: Goal['gear'],
	potCents: number | null
) {
	await getGoal(locals, id);
	await changeGoal(locals, id, { gear, ...(potCents ? { potCents } : {}) });
}

/** What to keep track of. Null stops, and its marks go. */
export async function setMeasure(locals: App.Locals, id: string, measure: Goal['measure']) {
	await getGoal(locals, id);
	await changeGoal(locals, id, { measure });
	if (measure) return;
	if (!locals.supabase) {
		sampleGoals.find((entry) => entry.id === id)!.marks = [];
		return;
	}
	const { error: problem } = await locals.supabase.from('goal_marks').delete().eq('goal_id', id);
	if (problem) dbError(problem);
}

/** Where it's at. One a day: a second replaces the first. */
export async function addMark(locals: App.Locals, id: string, mark: Omit<Mark, 'id'>) {
	await getGoal(locals, id);
	if (!locals.supabase) {
		const goal = sampleGoals.find((entry) => entry.id === id)!;
		goal.marks = [
			...goal.marks.filter((entry) => entry.on !== mark.on),
			{ id: crypto.randomUUID(), ...mark }
		];
		return;
	}
	const { error: problem } = await locals.supabase
		.from('goal_marks')
		.upsert(
			{ goal_id: id, marked_on: mark.on, value: mark.value, note: mark.note },
			{ onConflict: 'goal_id,marked_on' }
		);
	if (problem) dbError(problem);
}

export async function removeMark(locals: App.Locals, id: string, mark: string) {
	if (!locals.supabase) {
		const goal = sampleGoals.find((entry) => entry.id === id);
		if (goal) goal.marks = goal.marks.filter((entry) => entry.id !== mark);
		return;
	}
	const { error: problem } = await locals.supabase
		.from('goal_marks')
		.delete()
		.eq('goal_id', id)
		.eq('id', mark);
	if (problem) dbError(problem);
}

/** Ticks a day (this week's, up to today), or takes the tick back. */
export async function tickGoal(locals: App.Locals, id: string, day: string, done: boolean) {
	const goal = await getGoal(locals, id);
	if (!canTick(goal, day, todayISO())) error(400, 'Only recent days can be ticked.');
	// Did it after all.
	if (done && goal.skipped.includes(day))
		await changeGoal(locals, id, { skipped: goal.skipped.filter((entry) => entry !== day) });
	if (!locals.supabase) {
		const sample = sampleGoals.find((entry) => entry.id === id)!;
		sample.ticked = sample.ticked.filter((entry) => entry !== day);
		if (done) sample.ticked.push(day);
		return;
	}
	const days = locals.supabase.from('goal_days');
	const { error: problem } = done
		? await days.upsert(
				{ goal_id: id, done_on: day },
				{ onConflict: 'goal_id,done_on', ignoreDuplicates: true }
			)
		: await days.delete().eq('goal_id', id).eq('done_on', day);
	if (problem) dbError(problem);
}

/**
 * Money put in the pot, or taken out (`cents` below zero). Says why when it can't be. Never more
 * out than there is.
 */
export async function saveUp(
	locals: App.Locals,
	id: string,
	cents: number
): Promise<string | null> {
	const goal = await getGoal(locals, id, true);
	const pot = potOf(goal, todayISO());
	if (!pot) error(400, 'This goal hasn’t got a savings pot.');
	if (pot.saved + cents < 0) return 'There isn’t that much in the pot.';
	const on = todayISO();
	if (!locals.supabase) {
		const sample = sampleGoals.find((entry) => entry.id === id)!;
		sample.savings = [{ id: crypto.randomUUID(), cents, on }, ...sample.savings];
		return null;
	}
	const { error: problem } = await locals.supabase
		.from('goal_savings')
		.insert({ goal_id: id, cents, saved_on: on });
	if (problem) dbError(problem);
	return null;
}

/** Takes back an entry in the pot, for a slip of the thumb. */
export async function removeSaving(locals: App.Locals, id: string, entry: string) {
	if (!locals.supabase) {
		const goal = sampleGoals.find((goal) => goal.id === id);
		if (goal) goal.savings = goal.savings.filter((saving) => saving.id !== entry);
		return;
	}
	const { error: problem } = await locals.supabase
		.from('goal_savings')
		.delete()
		.eq('goal_id', id)
		.eq('id', entry);
	if (problem) dbError(problem);
}

/**
 * "Not today": the card goes till tomorrow and today's reminder doesn't come. Or not after all,
 * when the reminder's put back if its time is still ahead.
 */
export async function skipGoal(locals: App.Locals, id: string, day: string, skip: boolean) {
	const goal = await getGoal(locals, id);
	const now = zonedParts(new Date());
	if (day !== now.date) error(400, 'Only today can be skipped.');
	const others = goal.skipped.filter(
		(entry) => entry !== day && entry > addDays(day, -SKIPS_KEPT_DAYS)
	);
	const change: Change = { skipped: skip ? [...others, day] : others };
	if (skip) change.remindedOn = day;
	else if (goal.remindAt && goal.remindAt > now.time) change.remindedOn = null;
	await changeGoal(locals, id, change);
}

/** Their answer when it's been hard to get to: smaller, two weeks off, or as it is. */
export async function goEasy(locals: App.Locals, id: string, to: 'smaller' | 'break' | 'keep') {
	const goal = await getGoal(locals, id);
	const today = todayISO();
	const { monday } = thisWeek(goal, today);
	const change: Change = { easedOn: today };
	if (to === 'smaller')
		Object.assign(change, withNewTimes(goal, timesAfter(goal.times, 'easier', goal.per), today));
	if (to === 'break')
		change.weeksOff = [...new Set([...goal.weeksOff, monday, addDays(monday, 7)])];
	await changeGoal(locals, id, change);
}

/** This week off, or back on. */
export async function restGoal(locals: App.Locals, id: string, off: boolean) {
	const goal = await getGoal(locals, id);
	const { monday } = thisWeek(goal, todayISO());
	const others = goal.weeksOff.filter((week) => week !== monday);
	await changeGoal(locals, id, { weeksOff: off ? [...others, monday] : others });
}

/**
 * They got there, or not yet after all. Reminders stop with it: claim_goal_reminders goes by the
 * reminder time, so that's cleared.
 */
export async function reachGoal(locals: App.Locals, id: string, reached: boolean) {
	const goal = await getGoal(locals, id);
	const today = todayISO();
	if (reached && !hasStarted(goal, today)) error(400, 'It hasn’t started yet.');
	// A goal finished off after New Year still counts for its own year.
	const last = `${goal.year}-12-31`;
	await changeGoal(
		locals,
		id,
		reached ? { reachedOn: today < last ? today : last, remindAt: null } : { reachedOn: null }
	);
}

/** The month's look back: kept, with the pace and the next stop it settles on. */
export async function checkInGoal(
	locals: App.Locals,
	id: string,
	{ month, answer, note, milestone }: CheckIn & { milestone: string | null }
) {
	const goal = await getGoal(locals, id);
	const today = todayISO();
	// Already answered (on another phone, or twice): once is enough, or the pace would drop twice.
	if (reviewMonth(goal, today) !== month) return;

	const change: Change = withNewTimes(goal, timesAfter(goal.times, answer, goal.per), today);
	if (milestone !== null && milestoneDue(goal, today)) {
		change.milestone = milestone;
		change.milestoneBy = milestone ? milestoneDate(today) : null;
	}

	if (!locals.supabase) {
		sampleGoals
			.find((entry) => entry.id === id)!
			.checkIns.unshift({ month, answer: answer as Answer, note });
		return changeGoal(locals, id, change);
	}
	const checkIns = locals.supabase.from('goal_check_ins');
	const { error: problem } = await checkIns.insert({ goal_id: id, month, answer, note });
	if (problem?.code === '23505') return;
	if (problem) dbError(problem);
	try {
		await changeGoal(locals, id, change);
	} catch (failed) {
		// The answer goes too, so trying again starts from the same place.
		await locals.supabase.from('goal_check_ins').delete().eq('goal_id', id).eq('month', month);
		throw failed;
	}
}

/**
 * Lets a goal go: its days, look backs, reminders and the nudges it sent. Money in its savings pot
 * stays, as a pot in Money. True when there was some (let_goal_go does it all in one go).
 */
export async function letGoalGo(locals: App.Locals, id: string): Promise<boolean> {
	if (!locals.supabase) {
		const goal = sampleGoals.find((entry) => entry.id === id);
		if (!goal) return false;
		if (!potOf(goal, todayISO()) || goal.savings.reduce((sum, { cents }) => sum + cents, 0) <= 0) {
			await deleteGoal(locals, id);
			return false;
		}
		Object.assign(goal, {
			letGo: true,
			why: '',
			step: 'Put some money away',
			moreSteps: [],
			times: 1,
			per: 'week',
			earlierTimes: [],
			counts: 'taps',
			weekdays: [],
			remindAt: null,
			milestone: '',
			milestoneBy: null,
			weeksOff: [],
			skipped: [],
			easedOn: null,
			parts: [],
			shared: false,
			reachedOn: null,
			keptCents: null,
			treat: '',
			ticked: [],
			checkIns: [],
			measure: null,
			marks: []
		} satisfies Partial<Goal>);
		return true;
	}
	const { data, error: problem } = await locals.supabase.rpc('let_goal_go', { target: id });
	if (problem) dbError(problem);
	return data === true;
}

/** The whole row, pot and all: for a pot that's finished with. */
export async function deleteGoal(locals: App.Locals, id: string) {
	if (!locals.supabase) {
		const at = sampleGoals.findIndex((goal) => goal.id === id);
		if (at >= 0) sampleGoals.splice(at, 1);
		return;
	}
	const { error: problem } = await locals.supabase.from('goals').delete().eq('id', id);
	if (problem) dbError(problem);
}
