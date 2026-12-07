import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CALDAV_URL, NOTES_KEY, SUPABASE_SECRET_KEY, SUPABASE_URL } from '$app/env/private';
import { dbError } from '#lib/server/db.js';
import { getHouseholdId, myId } from '#lib/features/household/household.server.js';
import { seal, sealingKey, unseal } from '#lib/server/sealed.js';
import {
	PLAN_LOCATION_MAX,
	PLAN_NOTES_MAX,
	PLAN_TITLE_MAX
} from '#lib/features/plans/plan-input.js';
import { caldav, DavError, ICLOUD, type DavProblem } from './caldav.js';
import { syncCalendar, type ReadFile, type SyncStore } from './sync.js';

/**
 * Calendar sync in home base (step 3 of the calendar plan): connecting an Apple Account,
 * choosing its calendars, and the scheduled job that brings their events in as plans.
 *
 * People manage their own accounts and calendars through their own session (row-level
 * security). The job runs with nobody signed in, so it uses the project's secret key; it's the
 * only thing here that does, and it only touches calendars, their files and their plans.
 */

/** How often the job runs (wrangler.jsonc › triggers), less a little, so each run finds its calendars due. */
const DUE_AFTER_MS = 4 * 60_000;

/** Connecting needs the secret key (for the job) and NOTES_KEY (to seal the password). */
export const calendarSyncReady = () =>
	Boolean(SUPABASE_URL && SUPABASE_SECRET_KEY && sealingKey(NOTES_KEY));

let admin: SupabaseClient | null = null;
function adminClient() {
	admin ??= createClient(SUPABASE_URL!, SUPABASE_SECRET_KEY!, {
		auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
	});
	return admin;
}

const passwordContext = (accountId: string) => `calendar:${accountId}`;
const davBase = () => CALDAV_URL || ICLOUD;

// ---------------------------------------------------------------- what people see

export interface CalendarChoice {
	id: string;
	name: string;
	colour: string | null;
	chosen: boolean;
	private: boolean;
	syncedAt: string | null;
	problem: string | null;
}

export interface CalendarAccount {
	id: string;
	appleId: string;
	signedOut: boolean;
	calendars: CalendarChoice[];
}

interface SourceRow {
	id: string;
	name: string;
	colour: string | null;
	chosen: boolean;
	private: boolean;
	synced_at: string | null;
	problem: string | null;
}

/** Your connected accounts in this home, each with its calendars. */
export async function listMyCalendars(locals: App.Locals): Promise<CalendarAccount[]> {
	const { supabase } = locals;
	if (!supabase) return [];
	const home = await getHouseholdId(locals);
	const { data, error } = await supabase
		.from('calendar_accounts')
		.select(
			'id, apple_id, status, calendar_sources ( id, name, colour, chosen, private, synced_at, problem )'
		)
		.eq('profile_id', myId(locals))
		.eq('household_id', home)
		.order('created_at');
	if (error) dbError(error);
	return (data ?? []).map((row) => ({
		id: row.id as string,
		appleId: row.apple_id as string,
		signedOut: row.status === 'signed_out',
		calendars: ((row.calendar_sources ?? []) as SourceRow[])
			.map((source) => ({
				id: source.id,
				name: source.name || 'Untitled calendar',
				colour: source.colour,
				chosen: source.chosen,
				private: source.private,
				syncedAt: source.synced_at,
				problem: source.problem
			}))
			.sort((a, b) => Number(b.chosen) - Number(a.chosen) || a.name.localeCompare(b.name))
	}));
}

// ---------------------------------------------------------------- connecting

/** Apple's app-specific passwords: four groups of four letters. */
export function appPassword(typed: string): string | null {
	const letters = typed.replace(/[\s-]/g, '').toLowerCase();
	if (!/^[a-z]{16}$/.test(letters)) return null;
	return letters.match(/.{4}/g)!.join('-');
}

const CONNECT_PROBLEMS: Record<DavProblem, string> = {
	'signed-out':
		'Apple didn’t accept that. Check the email is your Apple Account’s, and use an app-specific password, not your usual one.',
	unreachable: 'iCloud didn’t answer. Try again in a minute.',
	gone: 'iCloud couldn’t find your calendars. Try again in a minute.',
	refused: 'iCloud turned that down. Try again, or make a new app-specific password.'
};

/**
 * Signs in to iCloud with an app-specific password and remembers the account and its
 * calendars (none chosen yet). Connecting the same Apple Account again just takes the new
 * password. Returns the account's id, or a message to show.
 */
export async function connectAccount(
	locals: App.Locals,
	appleIdTyped: string,
	passwordTyped: string
): Promise<{ accountId?: string; message?: string; field?: 'appleId' | 'password' }> {
	const { supabase } = locals;
	if (!supabase || !calendarSyncReady())
		return { message: 'Calendar sync isn’t set up on this server yet.' };
	const appleId = appleIdTyped.trim();
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(appleId) || appleId.length > 320)
		return { field: 'appleId', message: 'Put in the email you sign in to Apple with.' };
	const password = appPassword(passwordTyped);
	if (!password)
		return {
			field: 'password',
			message: 'An app-specific password is four groups of four letters, like abcd-efgh-ijkl-mnop.'
		};

	const dav = caldav({ appleId, password }, fetch, davBase());
	let home: string;
	let calendars: Awaited<ReturnType<typeof dav.calendars>>;
	try {
		home = await dav.home();
		calendars = (await dav.calendars(home)).filter((calendar) => calendar.events);
	} catch (problem) {
		if (problem instanceof DavError) return { message: CONNECT_PROBLEMS[problem.problem] };
		throw problem;
	}

	const household = await getHouseholdId(locals);
	const me = myId(locals);
	const { data: existing, error: findError } = await supabase
		.from('calendar_accounts')
		.select('id')
		.eq('profile_id', me)
		.eq('household_id', household)
		.ilike('apple_id', appleId.replace(/[%_\\]/g, '\\$&'))
		.maybeSingle();
	if (findError) dbError(findError);

	const accountId = (existing?.id as string | undefined) ?? crypto.randomUUID();
	const sealed = await seal(password, sealingKey(NOTES_KEY)!, passwordContext(accountId));
	const account = existing
		? supabase
				.from('calendar_accounts')
				.update({ sealed_password: sealed, home_url: home, status: 'ok' })
				.eq('id', accountId)
		: supabase.from('calendar_accounts').insert({
				id: accountId,
				household_id: household,
				apple_id: appleId,
				sealed_password: sealed,
				home_url: home
			});
	const { error: saveError } = await account;
	if (saveError) dbError(saveError);

	if (calendars.length) {
		const { error: sourcesError } = await supabase.from('calendar_sources').upsert(
			calendars.map((calendar) => ({
				account_id: accountId,
				household_id: household,
				url: calendar.url,
				name: calendar.name,
				colour: calendar.colour
			})),
			{ onConflict: 'account_id,url' }
		);
		if (sourcesError) dbError(sourcesError);
	}
	if (existing) {
		// Back in: anything that stopped for the old password can carry on now.
		await supabase.from('calendar_sources').update({ problem: null }).eq('account_id', accountId);
	}
	return { accountId };
}

/**
 * Saves which of an account's calendars come in, and which are private. A calendar taken out
 * loses its plans; one made private (or shared again) changes who sees its plans straight away.
 */
export async function chooseCalendars(
	locals: App.Locals,
	accountId: string,
	choices: { id: string; chosen: boolean; private: boolean }[]
) {
	const { supabase } = locals;
	if (!supabase || !calendarSyncReady()) return;
	const me = myId(locals);
	const { data, error } = await supabase
		.from('calendar_sources')
		.select('id, chosen, private')
		.eq('account_id', accountId)
		.eq('profile_id', me);
	if (error) dbError(error);

	const jobs: PromiseLike<{ error: unknown }>[] = [];
	for (const source of data ?? []) {
		const choice = choices.find((each) => each.id === source.id);
		if (!choice) continue;
		if (choice.chosen === source.chosen && choice.private === source.private) continue;
		const update: Record<string, unknown> = { chosen: choice.chosen, private: choice.private };
		if (choice.chosen && !source.chosen) Object.assign(update, { synced_at: null, problem: null });
		if (!choice.chosen && source.chosen) {
			// Taken out: its plans go, and it starts afresh if it's put back.
			Object.assign(update, { ctag: null, window_from: null, synced_at: null, problem: null });
			jobs.push(adminClient().from('plans').delete().eq('calendar_id', source.id));
			jobs.push(adminClient().from('calendar_files').delete().eq('source_id', source.id));
		} else if (choice.private !== source.private) {
			jobs.push(
				adminClient()
					.from('plans')
					.update({ private_to: choice.private ? me : null })
					.eq('calendar_id', source.id)
			);
		}
		jobs.push(supabase.from('calendar_sources').update(update).eq('id', source.id));
	}
	for (const result of await Promise.all(jobs)) {
		if (result.error) dbError(result.error as { message: string });
	}
}

/** Forgets an account: its calendars and every plan that came from them go with it. */
export async function disconnectAccount(locals: App.Locals, accountId: string) {
	const { supabase } = locals;
	if (!supabase) return;
	const { error } = await supabase
		.from('calendar_accounts')
		.delete()
		.eq('id', accountId)
		.eq('profile_id', myId(locals));
	if (error) dbError(error);
}

// ---------------------------------------------------------------- the job

const SOURCE_PROBLEMS: Record<DavProblem, string> = {
	'signed-out': 'iCloud stopped accepting the password. Put a new one in to carry on.',
	unreachable: 'iCloud didn’t answer last time. Trying again shortly.',
	gone: 'This calendar isn’t in iCloud any more.',
	refused: 'iCloud turned the last check down. Trying again shortly.'
};

interface DueRow {
	id: string;
	url: string;
	ctag: string | null;
	window_from: string | null;
	household_id: string;
	profile_id: string;
	private: boolean;
	account: { id: string; sealed_password: string; apple_id: string; status: string };
	household: { time_zone: string } | null;
}

/** Plans from a calendar, as the database keeps them. */
function planRows(source: DueRow, files: ReadFile[]) {
	const rows = [];
	for (const file of files) {
		for (const each of file.occurrences) {
			const description = each.notes.trim();
			const link = each.url?.trim() ?? '';
			const notes =
				link && !description.includes(link)
					? [description, link].filter(Boolean).join('\n\n')
					: description;
			rows.push({
				household_id: source.household_id,
				title: (each.title.trim() || 'Untitled').slice(0, PLAN_TITLE_MAX),
				notes: notes.slice(0, PLAN_NOTES_MAX),
				location: each.location
					.split(/\r?\n/)
					.map((line) => line.trim())
					.filter(Boolean)
					.join(', ')
					.slice(0, PLAN_LOCATION_MAX),
				starts_at: each.startsAt,
				ends_at: each.endsAt,
				all_day: each.allDay,
				// As calendar import spells it, so a plan imported from a file before is taken over.
				source_uid: each.occurrence ? `${file.uid}@${each.occurrence}` : file.uid,
				calendar_id: source.id,
				calendar_href: file.key,
				calendar_occurrence: each.occurrence,
				private_to: source.private ? source.profile_id : null,
				created_by: source.profile_id
			});
		}
	}
	return rows;
}

/** The database as sync's store, for one calendar. */
function databaseStore(db: SupabaseClient, source: DueRow): SyncStore {
	const check = <T>(result: { data: T; error: { message: string } | null }) => {
		if (result.error) throw new Error(`[calendar] ${result.error.message}`);
		return result.data;
	};
	return {
		async savedFiles(sourceId) {
			const rows = check(
				await db.from('calendar_files').select('href, etag, ends_at').eq('source_id', sourceId)
			);
			return (rows ?? []).map((row) => ({ key: row.href, etag: row.etag, endsAt: row.ends_at }));
		},

		async saveFiles(sourceId, files) {
			const keys = files.map((file) => file.key);
			const rows = planRows(source, files);
			const uids = rows.map((row) => row.source_uid).filter(Boolean);

			// What's there already: this calendar's plans for these events, and any plan in the
			// home with the same event (an earlier import, or someone else's calendar).
			const [mine, matching] = await Promise.all([
				db
					.from('plans')
					.select('id, source_uid')
					.eq('calendar_id', sourceId)
					.in('calendar_href', keys),
				uids.length
					? db
							.from('plans')
							.select('id, source_uid, calendar_id')
							.eq('household_id', source.household_id)
							.in('source_uid', uids)
					: Promise.resolve({ data: [], error: null })
			]);
			const kept = new Set(uids);
			const stale = (check(mine) ?? [])
				.filter((plan) => !kept.has(plan.source_uid))
				.map((plan) => plan.id as string);
			if (stale.length) check(await db.from('plans').delete().in('id', stale));

			const existing = new Map(
				(check(matching) ?? []).map((plan) => [
					plan.source_uid as string,
					plan as { id: string; calendar_id: string | null }
				])
			);
			const updates = [];
			const inserts = [];
			for (const row of rows) {
				const found = existing.get(row.source_uid);
				if (!found) inserts.push(row);
				else if (found.calendar_id === null || found.calendar_id === sourceId)
					updates.push({ id: found.id, ...row });
				// Otherwise another calendar in the home already brings this event in.
			}
			if (updates.length) check(await db.from('plans').upsert(updates, { onConflict: 'id' }));
			if (inserts.length)
				check(
					await db.from('plans').upsert(inserts, {
						onConflict: 'calendar_id,calendar_href,calendar_occurrence'
					})
				);

			check(
				await db.from('calendar_files').upsert(
					files.map((file) => ({
						source_id: sourceId,
						href: file.key,
						etag: file.etag,
						uid: file.uid,
						ics: file.ics,
						ends_at: file.endsAt
					})),
					{ onConflict: 'source_id,href' }
				)
			);
		},

		async removeFiles(sourceId, keys) {
			check(await db.from('plans').delete().eq('calendar_id', sourceId).in('calendar_href', keys));
			check(await db.from('calendar_files').delete().eq('source_id', sourceId).in('href', keys));
		},

		async finished(sourceId, ctag, windowFrom) {
			check(
				await db
					.from('calendar_sources')
					.update({
						ctag,
						window_from: windowFrom,
						synced_at: new Date().toISOString(),
						problem: null
					})
					.eq('id', sourceId)
			);
		}
	};
}

export interface SyncSummary {
	calendars: number;
	read: number;
	removed: number;
	problems: number;
}

/**
 * One run of the job: the calendars most overdue (or just yours, `profileId`), reading at most
 * `budget` events between them, so the run stays inside a Worker's CPU limit.
 */
export async function syncDue({
	profileId,
	limit = 3,
	budget = 6,
	force = false,
	now = new Date()
}: {
	profileId?: string;
	limit?: number;
	budget?: number;
	force?: boolean;
	now?: Date;
} = {}): Promise<SyncSummary> {
	const summary: SyncSummary = { calendars: 0, read: 0, removed: 0, problems: 0 };
	if (!calendarSyncReady()) return summary;
	const db = adminClient();
	const key = sealingKey(NOTES_KEY)!;

	let query = db
		.from('calendar_sources')
		.select(
			'id, url, ctag, window_from, household_id, profile_id, private, account:calendar_accounts!inner ( id, sealed_password, apple_id, status ), household:households ( time_zone )'
		)
		.eq('chosen', true)
		.eq('account.status', 'ok');
	if (!force)
		query = query.or(
			`synced_at.is.null,synced_at.lt.${new Date(now.getTime() - DUE_AFTER_MS).toISOString()}`
		);
	if (profileId) query = query.eq('profile_id', profileId);
	const { data, error } = await query.order('synced_at', { nullsFirst: true }).limit(limit);
	if (error) throw new Error(`[calendar] ${error.message}`);

	let left = budget;
	for (const source of (data ?? []) as unknown as DueRow[]) {
		summary.calendars += 1;
		const update = (fields: Record<string, unknown>) =>
			db.from('calendar_sources').update(fields).eq('id', source.id);
		const password = await unseal(
			source.account.sealed_password,
			key,
			passwordContext(source.account.id)
		);
		if (!password) {
			// Sealed with another key: only putting the password in again can fix it.
			await db
				.from('calendar_accounts')
				.update({ status: 'signed_out' })
				.eq('id', source.account.id);
			await update({ problem: SOURCE_PROBLEMS['signed-out'] });
			summary.problems += 1;
			continue;
		}
		const dav = caldav({ appleId: source.account.apple_id, password }, fetch, davBase());
		const outcome = await syncCalendar(
			{
				id: source.id,
				url: source.url,
				ctag: source.ctag,
				windowFrom: source.window_from,
				timeZone: source.household?.time_zone ?? 'Australia/Sydney'
			},
			dav,
			databaseStore(db, source),
			{ now, budget: left }
		);
		if (outcome.kind === 'unchanged') {
			await update({ synced_at: now.toISOString(), problem: null });
		} else if (outcome.kind === 'synced') {
			summary.read += outcome.read;
			summary.removed += outcome.removed;
			left -= outcome.read;
			// More to read: due again straight away.
			if (!outcome.done) await update({ synced_at: null, problem: null });
		} else {
			summary.problems += 1;
			if (outcome.problem === 'signed-out')
				await db
					.from('calendar_accounts')
					.update({ status: 'signed_out' })
					.eq('id', source.account.id);
			await update({ synced_at: now.toISOString(), problem: SOURCE_PROBLEMS[outcome.problem] });
		}
		if (left <= 0) break;
	}
	return summary;
}

/** Your calendars, brought up to date now (the "Check now" button). */
export async function syncMine(locals: App.Locals) {
	if (!locals.supabase) return null;
	return syncDue({ profileId: myId(locals), limit: 2, budget: 6, force: true });
}
