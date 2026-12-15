import { fail, redirect } from '@sveltejs/kit';
import { HEVY_PROBLEMS, HevyError, myExercises, myHevy } from '#lib/features/hevy/hevy.server.js';
import { latest, series } from '#lib/features/training/body.js';
import { newBests } from '#lib/features/training/compare.js';
import { minutesOf, volume, weeklyVolume } from '#lib/features/training/logged.js';
import { targetLine } from '#lib/features/training/progress.js';
import {
	checkIn,
	endBlock,
	getProfile,
	myBlocks,
	myBody,
	myWorkouts,
	startLighterWeek,
	syncWorkouts
} from '#lib/features/training/training.server.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * Training: today's session (or the next), the week, the check-in, the main lifts and recent
 * workouts, each a line. Personal, so it loads from the server each time.
 */
export const load: PageServerLoad = async ({ locals }) => {
	const [link, profile] = await Promise.all([myHevy(locals), getProfile(locals)]);
	if (link) await syncWorkouts(locals).catch(() => undefined);
	const [{ active, draft }, workouts, body] = await Promise.all([
		myBlocks(locals),
		link ? myWorkouts(locals, 60) : [],
		link && profile ? myBody(locals).catch(() => []) : []
	]);
	const note = active ? await checkIn(locals).catch(() => active.note) : null;
	const today = todayISO();
	const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();

	// This week, Monday first: each training day, and whether a session was logged that day.
	const monday = new Date(`${today}T12:00:00Z`);
	monday.setUTCDate(monday.getUTCDate() - ((weekday + 6) % 7));
	const week = Array.from({ length: 7 }, (_, index) => {
		const date = new Date(monday);
		date.setUTCDate(monday.getUTCDate() + index);
		const iso = date.toISOString().slice(0, 10);
		const day = date.getUTCDay();
		return {
			day,
			date: iso,
			today: iso === today,
			session: active?.plan.sessions.find((session) => session.weekday === day)?.key ?? null,
			done: workouts.some((workout) => todayISO(new Date(workout.startedAt)) === iso)
		};
	});

	// The main lifts: each session's first exercise (the big one), its target and best.
	const lifts = active
		? active.plan.sessions
				.map((session) => session.workout.exercises[0])
				.filter(
					(exercise, index, all) =>
						exercise &&
						all.findIndex((entry) => entry?.templateId === exercise.templateId) === index
				)
				.slice(0, 4)
				.map((exercise) => ({
					id: exercise.templateId,
					title: exercise.title,
					target: targetLine(exercise),
					best: active.plan.progress[exercise.templateId]?.bestSet ?? null
				}))
		: [];

	return {
		connected: Boolean(link),
		profile,
		active: active && {
			title: active.title,
			weeks: active.weeks,
			startsOn: active.startsOn,
			lighterUntil: active.deloadUntil && active.deloadUntil >= today ? active.deloadUntil : null,
			sessions: active.plan.sessions.map((session) => ({
				key: session.key,
				title: session.title,
				weekday: session.weekday,
				exercises: session.workout.exercises.length
			}))
		},
		draft: Boolean(draft),
		note,
		week,
		weekday,
		lifts,
		volume: weeklyVolume(workouts, today, (iso) => todayISO(new Date(iso))),
		recent: workouts.slice(0, 5).map((workout) => ({
			id: workout.id,
			title: workout.title || 'Workout',
			startedAt: workout.startedAt,
			minutes: minutesOf(workout),
			volume: volume(workout),
			bests: newBests(workout, workouts).length
		})),
		body:
			link && profile
				? {
						weight: latest(body, today).weight_kg ?? null,
						trend: series(body, 'weight_kg').slice(-12)
					}
				: null,
		catalogSize: link ? (await myExercises(locals)).length : 0
	};
};

export const actions: Actions = {
	lighter: async ({ locals }) => {
		try {
			await startLighterWeek(locals);
		} catch (problem) {
			if (problem instanceof HevyError)
				return fail(502, { message: HEVY_PROBLEMS[problem.problem] });
			throw problem;
		}
		return { lighter: true };
	},

	refresh: async ({ locals }) => {
		try {
			await syncWorkouts(locals, { force: true });
		} catch (problem) {
			if (problem instanceof HevyError)
				return fail(502, { message: HEVY_PROBLEMS[problem.problem] });
			throw problem;
		}
		return { refreshed: true };
	},

	end: async ({ locals }) => {
		await endBlock(locals);
		redirect(303, '/training');
	}
};
