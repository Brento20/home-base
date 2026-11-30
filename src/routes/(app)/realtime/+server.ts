import { json } from '@sveltejs/kit';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '$app/env/private';
import type { RequestHandler } from './$types';

/**
 * What the phone needs to listen for its home's changes (src/lib/data/realtime.ts): where
 * Supabase Realtime is, the public key, and your current access token (the one already in your
 * session cookie, kept fresh by hooks.server.ts), plus which channels are yours. Asked for again
 * whenever Realtime wants a new token. Nothing in sample mode: no database, nothing to hear.
 */
export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.supabase || !locals.user || !locals.householdId || !SUPABASE_URL)
		return new Response(null, { status: 204 });
	const { data } = await locals.supabase.auth.getSession();
	const token = data.session?.access_token;
	if (!token) return new Response(null, { status: 204 });
	return json(
		{
			url: SUPABASE_URL,
			key: SUPABASE_PUBLISHABLE_KEY,
			token,
			channels: [`household:${locals.householdId}`, `profile:${locals.user.id}`]
		},
		{ headers: { 'cache-control': 'private, no-store' } }
	);
};
