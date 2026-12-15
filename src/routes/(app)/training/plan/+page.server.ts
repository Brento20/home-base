import { fail, redirect } from '@sveltejs/kit';
import { HEVY_PROBLEMS, HevyError, myExercises } from '#lib/features/hevy/hevy.server.js';
import { minutesFor } from '#lib/features/hevy/workout.js';
import { targetLine } from '#lib/features/training/progress.js';
import { weeklySets } from '#lib/features/training/program.js';
import {
	discardDraft,
	myBlocks,
	planBlock,
	startBlock
} from '#lib/features/training/training.server.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * The plan: the draft waiting for review (Start sends it to Hevy), or the running block. Each
 * session a card; its exercises a line each, a tap away.
 */
export const load: PageServerLoad = async ({ locals }) => {
	const { active, draft } = await myBlocks(locals);
	const block = draft ?? active;
	if (!block) redirect(303, '/training');
	const catalog = new Map((await myExercises(locals)).map((exercise) => [exercise.id, exercise]));
	return {
		which: draft ? ('draft' as const) : ('active' as const),
		replacing: Boolean(draft && active),
		title: block.title,
		why: block.plan.why,
		weeks: block.weeks,
		sets: weeklySets(block.plan, catalog),
		sessions: block.plan.sessions.map((session) => ({
			key: session.key,
			title: session.title,
			weekday: session.weekday,
			focus: session.focus,
			minutes: minutesFor(session.workout),
			exercises: session.workout.exercises.map((exercise) => ({
				title: exercise.title,
				sets: exercise.sets.filter((set) => set.type !== 'warmup').length,
				target: targetLine(exercise)
			}))
		}))
	};
};

export const actions: Actions = {
	start: async ({ locals }) => {
		try {
			await startBlock(locals);
		} catch (problem) {
			if (problem instanceof HevyError)
				return fail(502, { message: HEVY_PROBLEMS[problem.problem] });
			throw problem;
		}
		redirect(303, '/training');
	},

	again: async ({ locals }) => {
		await planBlock(locals);
		return { again: true };
	},

	discard: async ({ locals }) => {
		await discardDraft(locals);
		redirect(303, '/training');
	}
};
