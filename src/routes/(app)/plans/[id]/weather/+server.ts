import { json } from '@sveltejs/kit';
import { getPlan } from '#lib/features/plans/plans.server.js';
import { planForecast } from '#lib/features/weather/weather.server.js';
import { todayISO } from '#lib/time.js';
import type { RequestHandler } from './$types';

/**
 * A plan's weather line, asked for after the plan page is drawn so it never holds the page up.
 * Nothing for a surprise that's still hidden from you: where it is would give it away.
 */
export const GET: RequestHandler = async ({ params, locals, fetch }) => {
	const plan = await getPlan(locals, params.id);
	const line =
		plan.surprise?.hidden && !plan.surprise.mine
			? null
			: await planForecast(locals, fetch, plan, todayISO());
	return json({ line }, { headers: { 'cache-control': 'private, max-age=600' } });
};
