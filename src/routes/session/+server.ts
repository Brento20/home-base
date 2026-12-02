import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/**
 * The one place the sign-in is renewed ahead of time (the gate in app.html). The sign-in lasts an
 * hour and each renewal retires the token it used, so renewals must not run side by side: the
 * page holds its other requests while this one runs, and they go out with the new sign-in.
 *
 * The hook has already checked the session (getClaims renews it in the last 90 seconds); with
 * under five minutes left, this renews it now. Sends back when it ends (seconds), or nothing
 * when there's no sign-in (signed out, or sample data).
 */
const MARGIN_S = 300;

export const GET: RequestHandler = async ({ locals }) => {
	const headers = { 'cache-control': 'private, no-store' };
	if (!locals.supabase || !locals.user) return new Response(null, { status: 204, headers });
	const { data } = await locals.supabase.auth.getSession();
	let expiresAt = data.session?.expires_at ?? null;
	if (expiresAt !== null && expiresAt - Date.now() / 1000 < MARGIN_S) {
		const renewed = await locals.supabase.auth.refreshSession();
		expiresAt = renewed.data.session?.expires_at ?? null;
	}
	return json({ expiresAt }, { headers });
};
