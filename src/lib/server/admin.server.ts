import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_SECRET_KEY, SUPABASE_URL } from '$app/env/private';

/**
 * The database with the project's secret key, for work no one person's session may do: calendar
 * sync's and task reminders' scheduled jobs, and Letterbox's daily word (which no phone may read). Every use says why
 * in its own module, and acts for the signed-in person only where it says so.
 */

export const adminReady = () => Boolean(SUPABASE_URL && SUPABASE_SECRET_KEY);

let admin: SupabaseClient | null = null;

export function adminClient() {
	admin ??= createClient(SUPABASE_URL!, SUPABASE_SECRET_KEY!, {
		auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
	});
	return admin;
}
