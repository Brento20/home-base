import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CALDAV_URL, NOTES_KEY, SUPABASE_SECRET_KEY, SUPABASE_URL } from '$app/env/private';
import { sealingKey, unseal } from '#lib/server/sealed.js';
import { ICLOUD } from './caldav.js';

/**
 * What calendar sync needs from the server: the secret-key database client (the sync job's,
 * since it runs with nobody signed in), the key that seals Apple passwords, and where iCloud is.
 */

/** Connecting needs the secret key (for the job) and NOTES_KEY (to seal the password). */
export const calendarSyncReady = () =>
	Boolean(SUPABASE_URL && SUPABASE_SECRET_KEY && sealingKey(NOTES_KEY));

let admin: SupabaseClient | null = null;

/** The database with the secret key: calendar sync's alone, and only for calendars and plans. */
export function adminClient() {
	admin ??= createClient(SUPABASE_URL!, SUPABASE_SECRET_KEY!, {
		auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
	});
	return admin;
}

export const passwordKey = () => sealingKey(NOTES_KEY)!;
export const passwordContext = (accountId: string) => `calendar:${accountId}`;
export const davBase = () => CALDAV_URL || ICLOUD;

/** An account's app-specific password, or null when it can't be opened (another key). */
export const openPassword = (sealed: string, accountId: string) =>
	unseal(sealed, passwordKey(), passwordContext(accountId));
