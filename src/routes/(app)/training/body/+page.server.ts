import { fail, redirect } from '@sveltejs/kit';
import { HEVY_PROBLEMS, HevyError, myHevy } from '#lib/features/hevy/hevy.server.js';
import { bodyFromForm, latest, MEASURES, series } from '#lib/features/training/body.js';
import {
	getProfile,
	logBody,
	myBody,
	saveProfile
} from '#lib/features/training/training.server.js';
import { restingSeries, restingTrend } from '#lib/features/training/health.js';
import { myHealth, myHealthLink } from '#lib/features/training/health.server.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * Your body: weight with its trend, body fat and the tape measurements, and a form for today's.
 * Kept in Hevy (one entry a day), shown only to you. Whether Claude sees them when planning is
 * a switch here too.
 */
export const load: PageServerLoad = async ({ locals }) => {
	const [link, profile] = await Promise.all([myHevy(locals), getProfile(locals)]);
	if (!link) redirect(303, '/profile/preferences/hevy');
	if (!profile) redirect(303, '/training/setup');
	let problem: string | null = null;
	const entries = await myBody(locals).catch((error) => {
		problem = error instanceof HevyError ? HEVY_PROBLEMS[error.problem] : 'Couldn’t reach Hevy.';
		return [];
	});
	const today = todayISO();
	const now = latest(entries, today);
	const [healthLink, readings] = await Promise.all([
		myHealthLink(locals),
		myHealth(locals, new Date(Date.now() - 60 * 86_400_000).toISOString())
	]);
	return {
		problem,
		heightCm: profile.heightCm,
		useBody: profile.useBody,
		measures: MEASURES.map(({ key, label, unit, main, step }) => ({
			key,
			label,
			unit,
			main,
			step,
			now: now[key] ?? null
		})),
		weight: series(entries, 'weight_kg').slice(-30),
		loggedToday: entries.some((entry) => entry.date === today),
		heart: {
			connected: Boolean(healthLink),
			resting: restingTrend(readings),
			series: restingSeries(readings)
		}
	};
};

export const actions: Actions = {
	log: async ({ request, locals }) => {
		const values = bodyFromForm(await request.formData());
		if (!values) return fail(400, { message: 'Pop a number in, and check it looks right.' });
		try {
			await logBody(locals, values);
		} catch (problem) {
			if (problem instanceof HevyError)
				return fail(502, { message: HEVY_PROBLEMS[problem.problem] });
			throw problem;
		}
		return { logged: true };
	},

	settings: async ({ request, locals }) => {
		const form = await request.formData();
		const profile = await getProfile(locals);
		if (!profile) redirect(303, '/training/setup');
		const typed = String(form.get('heightCm') ?? '').trim();
		const height = typed ? Math.round(Number(typed)) : null;
		if (height !== null && !(height >= 100 && height <= 250))
			return fail(400, { message: 'Height in centimetres, between 100 and 250.' });
		await saveProfile(locals, {
			...profile,
			heightCm: height,
			useBody: form.getAll('useBody').includes('on')
		});
		return { saved: true };
	}
};
