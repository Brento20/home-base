import type { Task } from '#lib/types.js';

/** A task is a chore, a dinner (a recipe on it) or a workout (a workout on it). */
export type TaskKind = 'chore' | 'dinner' | 'workout';

export const kindOf = (task: Pick<Task, 'recipe' | 'workout'>): TaskKind =>
	task.recipe ? 'dinner' : task.workout ? 'workout' : 'chore';

export const KIND_LABEL: Record<TaskKind, string> = {
	chore: 'Chore',
	dinner: 'Dinner',
	workout: 'Workout'
};

/** Where tapping it goes: the cook view, the workout, or the chore. */
export const taskHref = (task: Pick<Task, 'id' | 'recipe' | 'workout'>) =>
	task.recipe
		? `/dinner/cook/${task.id}`
		: task.workout
			? `/workout/${task.id}`
			: `/lists/tasks/${task.id}`;
