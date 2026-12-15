import { fail, redirect } from '@sveltejs/kit';
import { HEVY_PROBLEMS, HevyError, myExercises } from '#lib/features/hevy/hevy.server.js';
import { minutesFor } from '#lib/features/hevy/workout.js';
import { targetLine } from '#lib/features/training/progress.js';
import { groupSets, muscleLoad, muscleSets } from '#lib/features/training/program.js';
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
		summary: block.plan.summary ?? null,
		byAi: Boolean(block.plan.byAi),
		load: muscleLoad(block.plan.sessions, catalog),
		groups: groupSets(muscleSets(block.plan.sessions, catalog)),
		weeks: block.weeks,
		sessions: block.plan.sessions.map((session) => ({
			key: session.key,
			title: session.title,
			weekday: session.weekday,
			focus: session.focus,
			minutes: minutesFor(session.workout),
			load: muscleLoad([session], catalog),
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

	/** A fresh plan from the same answers, changed the way they asked (if they did). */
	again: async ({ request, locals }) => {
		const change = String((await request.formData()).get('change') ?? '')
			.trim()
			.slice(0, 200);
		try {
			const { byAi } = await planBlock(locals, { change });
			return { again: true, byAi };
		} catch (problem) {
			console.error('[training] plan again', problem instanceof Error ? problem.message : problem);
			return fail(500, { message: 'Couldn’t plan it again just now. Give it another go.' });
		}
	},

	discard: async ({ locals }) => {
		try {
			await discardDraft(locals);
		} catch (problem) {
			console.error('[training] discard', problem instanceof Error ? problem.message : problem);
			return fail(500, { message: 'Couldn’t bin that plan just now. Try again.' });
		}
		redirect(303, '/training');
	}
};
