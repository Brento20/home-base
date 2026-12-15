import { dbError } from '#lib/server/db.js';
import { getHouseholdId, myId } from '#lib/features/household/household.server.js';
import { rememberRoutine, sampleRoutineOf } from '#lib/features/hevy/workouts.server.js';
import { completeTask } from '#lib/features/tasks/tasks.server.js';
import { sampleProfiles, sampleTasks } from '#lib/server/sample-data.js';
import { addDays, todayISO } from '#lib/time.js';
import type { LoggedWorkout } from './logged.js';
import type { Block, Session } from './program.js';

/**
 * A block's sessions as workout tasks: one a session a week, on its day, for the person
 * training. They sit in Today's row, the task lists and the week's jobs like any chore, and
 * tick themselves off (point and all) when a workout from that routine is logged in Hevy.
 * Built workouts sent to Hevy tick off the same way.
 */

const sessionId = (block: Pick<Block, 'id'>, session: Pick<Session, 'key'>) =>
	`${block.id}:${session.key}`;

/** The session's days in the block that fall from `from` to `to` (inclusive). */
export function sessionDates(
	startsOn: string,
	weeks: number,
	weekday: number,
	from: string,
	to: string
) {
	const first = new Date(`${startsOn}T12:00:00Z`);
	const ahead = (weekday - first.getUTCDay() + 7) % 7;
	const dates: string[] = [];
	for (let week = 0; week < weeks; week++) {
		const date = addDays(startsOn, ahead + week * 7);
		if (date >= from && date <= to) dates.push(date);
	}
	return dates;
}

/**
 * The block's sessions for the coming week onto the task list (a week at a time, so the list
 * isn't a wall of sessions). Run when the block starts and on each sync; a session already on
 * the list for its day, ticked or not, isn't added again.
 */
export async function scheduleSessions(locals: App.Locals, block: Block) {
	if (!block.startsOn || block.status !== 'active') return;
	const today = todayISO();
	const until = addDays(today, 6);
	const wanted = block.plan.sessions.flatMap((session) =>
		sessionDates(block.startsOn!, block.weeks, session.weekday, today, until).map((date) => ({
			session,
			date
		}))
	);
	if (!wanted.length) return;
	const have = await scheduled(locals, block, today, until);
	const rows = wanted.filter(
		({ session, date }) => !have.has(`${sessionId(block, session)}|${date}`)
	);
	if (!rows.length) return;
	if (!locals.supabase) {
		for (const { session, date } of rows) {
			const id = crypto.randomUUID();
			sampleTasks.push({
				id,
				title: session.title,
				notes: '',
				assigneeId: sampleProfiles[0].id,
				dueOn: date,
				repeat: 'none',
				completedAt: null,
				completedBy: null,
				createdBy: sampleProfiles[0].id,
				dueTime: null,
				recipeId: null,
				servings: null,
				recipe: null,
				workout: { ...session.workout, session: sessionId(block, session) }
			});
			if (session.routineId) await rememberRoutine(locals, id, session.routineId);
		}
		return;
	}
	const household = await getHouseholdId(locals);
	const me = myId(locals);
	const { error: problem } = await locals.supabase.from('tasks').insert(
		rows.map(({ session, date }) => ({
			household_id: household,
			title: session.title,
			assignee_id: me,
			due_on: date,
			workout: session.workout,
			hevy_routine_id: session.routineId,
			training_session: sessionId(block, session)
		}))
	);
	if (problem) dbError(problem);
}

/** "<session>|<date>" for the block's session tasks in a range, ticked or not. */
async function scheduled(locals: App.Locals, block: Block, from: string, to: string) {
	const prefix = `${block.id}:`;
	if (!locals.supabase)
		return new Set(
			sampleTasks
				.filter((task) => task.workout?.session?.startsWith(prefix) && task.dueOn)
				.map((task) => `${task.workout!.session}|${task.dueOn}`)
		);
	const { data, error: problem } = await locals.supabase
		.from('tasks')
		.select('training_session, due_on')
		.like('training_session', `${prefix}%`)
		.gte('due_on', from)
		.lte('due_on', to);
	if (problem) dbError(problem);
	return new Set((data ?? []).map((row) => `${row.training_session}|${row.due_on}`));
}

/** What's left of a block's sessions off the list (it ended, or a new one started). */
export async function clearSessions(locals: App.Locals, block: Pick<Block, 'id'>) {
	const prefix = `${block.id}:`;
	if (!locals.supabase) {
		for (let index = sampleTasks.length - 1; index >= 0; index--) {
			const task = sampleTasks[index];
			if (!task.completedAt && task.workout?.session?.startsWith(prefix))
				sampleTasks.splice(index, 1);
		}
		return;
	}
	const { error: problem } = await locals.supabase
		.from('tasks')
		.delete()
		.like('training_session', `${prefix}%`)
		.is('completed_at', null);
	if (problem) dbError(problem);
}

/** A session renamed or changed: its tasks still to come follow. */
export async function renameSessions(locals: App.Locals, block: Block, session: Session) {
	const id = sessionId(block, session);
	if (!locals.supabase) {
		for (const task of sampleTasks)
			if (!task.completedAt && task.workout?.session === id)
				Object.assign(task, { title: session.title, workout: { ...session.workout, session: id } });
		return;
	}
	const { error: problem } = await locals.supabase
		.from('tasks')
		.update({ title: session.title, workout: session.workout })
		.eq('training_session', id)
		.is('completed_at', null);
	if (problem) dbError(problem);
}

/**
 * Workouts just logged in Hevy tick off their tasks: the open workout task from the same
 * routine that's nearest the day it was done (within a week either side, or undated). A
 * session that's two days gone and still open was missed; it comes off the list rather than
 * nagging. Returns how many were ticked.
 */
export async function tickFromHevy(locals: App.Locals, workouts: LoggedWorkout[]) {
	const logged = workouts.filter((workout) => workout.routineId);
	const today = todayISO();
	const open = await myOpenWorkoutTasks(locals);
	let ticked = 0;
	const used = new Set<string>();
	for (const workout of [...logged].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
		const day = todayISO(new Date(workout.startedAt));
		const match = open
			.filter((task) => !used.has(task.id) && task.routineId === workout.routineId)
			.filter((task) => !task.dueOn || Math.abs(daysApart(task.dueOn, day)) <= 6)
			.sort(
				(a, b) =>
					Math.abs(daysApart(a.dueOn ?? day, day)) - Math.abs(daysApart(b.dueOn ?? day, day))
			)[0];
		if (!match) continue;
		used.add(match.id);
		await completeTask(locals, match.id);
		ticked++;
	}
	const missed = open.filter(
		(task) => task.session && !used.has(task.id) && task.dueOn && task.dueOn < addDays(today, -2)
	);
	if (missed.length)
		await dropTasks(
			locals,
			missed.map((task) => task.id)
		);
	return ticked;
}

const daysApart = (a: string, b: string) => (Date.parse(a) - Date.parse(b)) / 86_400_000;

interface OpenWorkout {
	id: string;
	dueOn: string | null;
	routineId: string | null;
	session: string | null;
}

async function myOpenWorkoutTasks(locals: App.Locals): Promise<OpenWorkout[]> {
	if (!locals.supabase)
		return sampleTasks
			.filter(
				(task) => task.workout && !task.completedAt && task.assigneeId === sampleProfiles[0].id
			)
			.map((task) => ({
				id: task.id,
				dueOn: task.dueOn,
				routineId: sampleRoutineOf(task.id),
				session: task.workout?.session ?? null
			}));
	const { data, error: problem } = await locals.supabase
		.from('tasks')
		.select('id, due_on, hevy_routine_id, training_session')
		.eq('assignee_id', myId(locals))
		.not('workout', 'is', null)
		.is('completed_at', null)
		.limit(200);
	if (problem) dbError(problem);
	return (data ?? []).map((row) => ({
		id: row.id as string,
		dueOn: (row.due_on as string | null) ?? null,
		routineId: (row.hevy_routine_id as string | null) ?? null,
		session: (row.training_session as string | null) ?? null
	}));
}

async function dropTasks(locals: App.Locals, ids: string[]) {
	if (!locals.supabase) {
		for (let index = sampleTasks.length - 1; index >= 0; index--)
			if (ids.includes(sampleTasks[index].id)) sampleTasks.splice(index, 1);
		return;
	}
	const { error: problem } = await locals.supabase.from('tasks').delete().in('id', ids);
	if (problem) dbError(problem);
}
