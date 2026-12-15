import { error } from '@sveltejs/kit';
import { dbError } from '#lib/server/db.js';
import { getHouseholdId, myId } from '#lib/features/household/household.server.js';
import { sampleProfiles, sampleTasks } from '#lib/server/sample-data.js';
import { toTask, WORKOUT_COLUMNS } from '#lib/features/tasks/tasks.server.js';
import { addDays, isValidDateISO, todayISO } from '#lib/time.js';
import { sampleHevy } from './hevy.server.js';
import type { Workout } from './workout.js';
import type { Task, WorkoutTask } from '#lib/types.js';

/**
 * Workouts are tasks: the person who built it does it, on the day they pick (or whenever), and
 * ticking it off works like any chore. The workout itself rides along on the task (tasks.workout),
 * with the Hevy routine it became once it's sent (tasks.hevy_routine_id).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** When it's for: today, tomorrow, a date, or whenever ('none'). */
export function dueFromForm(form: FormData, today = todayISO()): string | null | undefined {
	const due = String(form.get('due') ?? 'today');
	if (due === 'none') return null;
	if (due === 'tomorrow') return addDays(today, 1);
	if (due === 'date') {
		const date = String(form.get('dueDate') ?? '');
		return isValidDateISO(date) ? date : undefined;
	}
	return today;
}

/** Sample mode keeps a sent workout's routine here, by task. */
const sampleRoutines = new Map<string, string>();
export const sampleRoutineOf = (taskId: string) => sampleRoutines.get(taskId) ?? null;

export async function createWorkout(
	locals: App.Locals,
	workout: Workout,
	dueOn: string | null
): Promise<string> {
	const { supabase } = locals;
	if (!supabase) {
		const id = crypto.randomUUID();
		sampleTasks.push({
			id,
			title: workout.title,
			notes: '',
			assigneeId: sampleProfiles[0].id,
			dueOn,
			repeat: 'none',
			completedAt: null,
			completedBy: null,
			createdBy: sampleProfiles[0].id,
			dueTime: null,
			recipeId: null,
			servings: null,
			recipe: null,
			workout
		});
		return id;
	}
	const { data, error: problem } = await supabase
		.from('tasks')
		.insert({
			household_id: await getHouseholdId(locals),
			title: workout.title,
			assignee_id: myId(locals),
			due_on: dueOn,
			workout
		})
		.select('id')
		.single();
	if (problem) dbError(problem);
	return data!.id as string;
}

export async function getWorkout(locals: App.Locals, taskId: string): Promise<WorkoutTask> {
	const { supabase } = locals;
	let found: WorkoutTask | null = null;
	if (!supabase) {
		const task = sampleTasks.find((entry) => entry.id === taskId);
		if (task?.workout && 'exercises' in task.workout)
			found = {
				...task,
				workout: task.workout as Workout,
				hevyRoutineId: sampleRoutines.get(taskId) ?? null,
				session: task.workout.session ?? null
			};
	} else if (UUID.test(taskId)) {
		const { data, error: problem } = await supabase
			.from('tasks')
			.select(WORKOUT_COLUMNS)
			.eq('id', taskId)
			.maybeSingle();
		if (problem) dbError(problem);
		if (data?.workout)
			found = {
				...toTask(data),
				workout: data.workout as Workout,
				hevyRoutineId: (data.hevy_routine_id as string | null) ?? null,
				session: (data.training_session as string | null) ?? null
			};
	}
	if (!found) error(404, 'That workout isn’t on the list any more.');
	return found;
}

/** A changed workout (and day). Its routine in Hevy follows when it's next sent. */
export async function updateWorkout(
	locals: App.Locals,
	taskId: string,
	workout: Workout,
	dueOn: string | null
) {
	const { supabase } = locals;
	if (!supabase) {
		const task = sampleTasks.find((entry) => entry.id === taskId);
		if (!task?.workout) error(404, 'That workout isn’t on the list any more.');
		Object.assign(task, { title: workout.title, workout, dueOn } satisfies Partial<Task>);
		return;
	}
	const { data, error: problem } = await supabase
		.from('tasks')
		.update({ title: workout.title, workout, due_on: dueOn })
		.eq('id', taskId)
		.not('workout', 'is', null)
		.select('id');
	if (problem) dbError(problem);
	if (!data?.length) error(404, 'That workout isn’t on the list any more.');
}

export async function rememberRoutine(locals: App.Locals, taskId: string, routineId: string) {
	if (!locals.supabase) {
		sampleRoutines.set(taskId, routineId);
		return;
	}
	const { error: problem } = await locals.supabase
		.from('tasks')
		.update({ hevy_routine_id: routineId })
		.eq('id', taskId);
	if (problem) dbError(problem);
}

/** For tests in sample mode. */
export const forgetSampleRoutines = () => {
	sampleRoutines.clear();
	sampleHevy.routines.clear();
};
