import { createClient } from '@supabase/supabase-js';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '$app/env/private';
import { listGroups } from '#lib/features/expenses/expenses.server.js';
import { getHousehold } from '#lib/features/household/household.server.js';
import { adminClient, adminReady } from '#lib/server/admin.server.js';
import type { DeletionFacts } from './delete-account.js';

/**
 * Deletes the signed-in person's account, for good. In order:
 *
 * 1. their password, checked with Supabase Auth, so an unlocked phone isn't enough;
 * 2. their files, listed by the database (account_files) and removed through the Storage API,
 *    while there's still a record of whose they were;
 * 3. the sign-in, whose delete sets off erase_person (20261231000800_delete_account.sql), which
 *    clears or hands over everything in the database in one go, or not at all.
 *
 * It uses the project's secret key because no one's own session may delete a sign-in. The person
 * is always the one in the verified session, never an id from the form.
 */

/** Files the Storage API is asked to remove at a time. */
const FILES_AT_A_TIME = 100;

/** Whether accounts can be deleted here: sample mode only acts it out; otherwise it needs the key. */
export const canDeleteAccounts = (locals: App.Locals) => !locals.supabase || adminReady();

export async function deletionFacts(locals: App.Locals): Promise<DeletionFacts> {
	if (!locals.householdId)
		return { homeName: null, alone: false, handsOver: false, unsettled: false };
	const [{ household, me }, groups] = await Promise.all([getHousehold(locals), listGroups(locals)]);
	const alone = household.members.length === 1;
	return {
		homeName: household.name,
		alone,
		handsOver: !alone && household.ownerIds.length === 1 && household.ownerIds[0] === me.id,
		unsettled: groups.some((group) => !group.personal && group.myNetCents !== 0)
	};
}

const TRY_AGAIN = 'Your account wasn’t deleted. Try again in a moment.';

/** Whether this is the person's password, asked with a client that keeps no session. */
async function checkPassword(user: { id: string; email: string | null }, password: string) {
	if (!user.email) return TRY_AGAIN;
	const visitor = createClient(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
		auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
	});
	const { data, error } = await visitor.auth.signInWithPassword({ email: user.email, password });
	if (error?.code === 'invalid_credentials') return 'That’s not your password.';
	if (error?.status === 429) return 'Too many tries. Wait a few minutes, then try again.';
	if (error) {
		console.error('[delete account] password', error.code ?? error.message);
		return TRY_AGAIN;
	}
	// The check made a session of its own: end it, in case the rest doesn't go through.
	await visitor.auth.signOut({ scope: 'local' });
	return data.user?.id === user.id ? null : TRY_AGAIN;
}

async function removeFiles(person: string): Promise<boolean> {
	const admin = adminClient();
	let last = '';
	// The API hands back 1,000 rows at most, so ask again until there are none left.
	for (;;) {
		const { data, error } = await admin.rpc('account_files', { person });
		if (error) {
			console.error('[delete account] files', error.code ?? error.message);
			return false;
		}
		const files = (data ?? []) as { bucket: string; path: string }[];
		if (files.length === 0) return true;
		// The same files again: they aren't going, so stop rather than go round for ever.
		const first = `${files[0].bucket}/${files[0].path}`;
		if (first === last) {
			console.error('[delete account] files still there after removing them');
			return false;
		}
		last = first;
		const byBucket = new Map<string, string[]>();
		for (const { bucket, path } of files)
			byBucket.set(bucket, [...(byBucket.get(bucket) ?? []), path]);
		for (const [bucket, paths] of byBucket) {
			for (let at = 0; at < paths.length; at += FILES_AT_A_TIME) {
				const { error: problem } = await admin.storage
					.from(bucket)
					.remove(paths.slice(at, at + FILES_AT_A_TIME));
				if (problem) {
					console.error('[delete account] storage', bucket, problem.message);
					return false;
				}
			}
		}
	}
}

/** Deletes it. A message means it didn't happen, and the account still works. */
export async function deleteAccount(
	locals: App.Locals,
	password: string
): Promise<{ message: string | null }> {
	if (!password) return { message: 'Enter your password.' };
	const { supabase, user } = locals;
	if (!supabase) return { message: null }; // Sample mode: nobody to delete.
	if (!user || !adminReady()) return { message: TRY_AGAIN };

	const wrong = await checkPassword(user, password);
	if (wrong) return { message: wrong };

	if (!(await removeFiles(user.id))) return { message: TRY_AGAIN };
	const { error } = await adminClient().auth.admin.deleteUser(user.id);
	if (error) {
		console.error('[delete account] sign-in', error.code ?? error.message);
		return { message: TRY_AGAIN };
	}

	// Clears this phone's sign-in cookies; the session itself went with the account.
	await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
	locals.user = null;
	return { message: null };
}
