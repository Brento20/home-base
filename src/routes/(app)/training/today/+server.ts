import { json } from '@sveltejs/kit';
import { trainingToday } from '#lib/features/training/training.server.js';
import type { RequestHandler } from './$types';

/**
 * The Training tile on Today (TrainingTile.svelte): today's session, or the next, or "set up".
 * Asked for after Today is drawn, so Hevy's speed never holds the page up; it also brings in any
 * workouts logged since (every five minutes at most), which moves the targets on.
 */
export const GET: RequestHandler = async ({ locals }) =>
	json(await trainingToday(locals), { headers: { 'cache-control': 'private, no-store' } });
