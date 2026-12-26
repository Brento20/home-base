import { dbError } from '#lib/server/db.js';
import { getHouseholdId, myId } from '#lib/features/household/household.server.js';
import { seal } from '#lib/server/sealed.js';
import { caldav, DavError, type DavProblem, type RemoteCalendar } from './caldav.js';
import {
	adminClient,
	calendarSyncReady,
	davBase,
	openPassword,
	passwordContext,
	passwordKey
} from './calendar-env.server.js';
import { flushOutbox, syncDue } from './calendar-job.server.js';

export { calendarSyncReady } from './calendar-env.server.js';
export { flushOutbox, runCalendarJob, syncDue } from './calendar-job.server.js';

/**
 * Calendar sync, the part people use (steps 3 and 4 of the calendar plan): connecting an Apple
 * Account, choosing its calendars and which only you see, and picking the home base calendar,
 * where the home's plans go, and the dinners calendar. People manage their own accounts and calendars through their own
 * session (row-level security). The job that does the syncing is calendar-job.server.ts.
 */

// ---------------------------------------------------------------- what people see

export interface CalendarChoice {
	id: string;
	name: string;
	colour: string | null;
	chosen: boolean;
	private: boolean;
	/** This account can change its events (null: not known until the list is read again). */
	writable: boolean | null;
	homeBase: boolean;
	/** Where the home's dinners go. */
	dinners: boolean;
	syncedAt: string | null;
	problem: string | null;
}

export interface CalendarAccount {
	id: string;
	appleId: string;
	signedOut: boolean;
	calendars: CalendarChoice[];
}

/** The home's home base calendar, where its plans go, and whose it is. */
export interface HomeBaseCalendar {
	id: string;
	name: string;
	colour: string | null;
	owner: string;
	mine: boolean;
	/** The default alert, in minutes before (alerts.ts); null for none. */
	alertMinutes: number | null;
}

/** The home's dinners calendar, where its dinners go, and whose it is. */
export type DinnersCalendar = Omit<HomeBaseCalendar, 'alertMinutes'>;

interface SourceRow {
	id: string;
	name: string;
	colour: string | null;
	chosen: boolean;
	private: boolean;
	writable: boolean | null;
	home_base: boolean;
	dinners: boolean;
	synced_at: string | null;
	problem: string | null;
}

/** Your connected accounts in this home, with their calendars, and where plans and dinners go. */
export async function listMyCalendars(locals: App.Locals): Promise<{
	accounts: CalendarAccount[];
	homeBase: HomeBaseCalendar | null;
	dinners: DinnersCalendar | null;
}> {
	const { supabase } = locals;
	if (!supabase) return { accounts: [], homeBase: null, dinners: null };
	const home = await getHouseholdId(locals);
	const me = myId(locals);
	const [accounts, special] = await Promise.all([
		supabase
			.from('calendar_accounts')
			.select(
				'id, apple_id, status, calendar_sources ( id, name, colour, chosen, private, writable, home_base, dinners, synced_at, problem )'
			)
			.eq('profile_id', me)
			.eq('household_id', home)
			.order('created_at'),
		supabase
			.from('calendar_sources')
			.select(
				'id, name, colour, profile_id, alert_minutes, home_base, dinners, owner:profiles ( display_name )'
			)
			.eq('household_id', home)
			.or('home_base.eq.true,dinners.eq.true')
	]);
	if (accounts.error) dbError(accounts.error);
	if (special.error) dbError(special.error);
	const homes = (special.data ?? []) as unknown as {
		id: string;
		name: string;
		colour: string | null;
		profile_id: string;
		alert_minutes: number | null;
		home_base: boolean;
		dinners: boolean;
		owner: { display_name: string } | null;
	}[];
	const described = (row: (typeof homes)[number]) => ({
		id: row.id,
		name: row.name || 'Untitled calendar',
		colour: row.colour,
		owner: row.owner?.display_name || 'Someone',
		mine: row.profile_id === me
	});
	const base = homes.find((row) => row.home_base);
	const dinners = homes.find((row) => row.dinners);
	return {
		accounts: (accounts.data ?? []).map((row) => ({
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
					writable: source.writable,
					homeBase: source.home_base,
					dinners: source.dinners,
					syncedAt: source.synced_at,
					problem: source.problem
				}))
				.sort((a, b) => Number(b.chosen) - Number(a.chosen) || a.name.localeCompare(b.name))
		})),
		homeBase: base ? { ...described(base), alertMinutes: base.alert_minutes } : null,
		dinners: dinners ? described(dinners) : null
	};
}

// ---------------------------------------------------------------- connecting

/** Apple's app-specific passwords: four groups of four letters. */
export function appPassword(typed: string): string | null {
	const letters = typed.replace(/[\s-]/g, '').toLowerCase();
	if (!/^[a-z]{16}$/.test(letters)) return null;
	return letters.match(/.{4}/g)!.join('-');
}

const CONNECT_PROBLEMS: Record<DavProblem, string> = {
	'signed-out': 'Apple didn’t accept that. Check the email and app-specific password.',
	unreachable: 'Couldn’t reach iCloud. Try again.',
	gone: 'Couldn’t find your calendars. Try again.',
	conflict: 'Couldn’t connect. Try again.',
	refused: 'Couldn’t connect. Try again, or create a new app-specific password.'
};

/** Remembers an account's calendars as iCloud lists them now: names, colours, which can change. */
async function saveCalendarList(
	supabase: NonNullable<App.Locals['supabase']>,
	accountId: string,
	household: string,
	calendars: RemoteCalendar[]
) {
	if (!calendars.length) return;
	const { error } = await supabase.from('calendar_sources').upsert(
		calendars.map((calendar) => ({
			account_id: accountId,
			household_id: household,
			url: calendar.url,
			name: calendar.name,
			colour: calendar.colour,
			writable: calendar.writable
		})),
		{ onConflict: 'account_id,url' }
	);
	if (error) dbError(error);
}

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
	if (!supabase || !calendarSyncReady()) return { message: 'Calendar sync isn’t set up yet.' };
	const appleId = appleIdTyped.trim();
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(appleId) || appleId.length > 320)
		return { field: 'appleId', message: 'Enter the email for your Apple Account.' };
	const password = appPassword(passwordTyped);
	if (!password)
		return {
			field: 'password',
			message: 'App-specific passwords look like abcd-efgh-ijkl-mnop.'
		};

	const dav = caldav({ appleId, password }, fetch, davBase());
	let home: string;
	let calendars: RemoteCalendar[];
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
	const sealed = await seal(password, passwordKey(), passwordContext(accountId));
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

	await saveCalendarList(supabase, accountId, household, calendars);
	if (existing) {
		// Back in: anything that stopped for the old password can carry on now, and changes made
		// here meanwhile go out.
		await supabase.from('calendar_sources').update({ problem: null }).eq('account_id', accountId);
	}
	return { accountId };
}

/**
 * Reads an account's calendar list from iCloud again, with the password it already has: for a
 * calendar made in the Calendar app since (the home base calendar, say).
 */
export async function refreshCalendars(
	locals: App.Locals,
	accountId: string
): Promise<string | null> {
	const { supabase } = locals;
	if (!supabase || !calendarSyncReady()) return null;
	const { data: account, error } = await supabase
		.from('calendar_accounts')
		.select('id, apple_id, sealed_password, home_url, household_id')
		.eq('id', accountId)
		.eq('profile_id', myId(locals))
		.maybeSingle();
	if (error) dbError(error);
	if (!account) return null;
	const password = await openPassword(account.sealed_password, account.id);
	if (!password) return CONNECT_PROBLEMS['signed-out'];
	try {
		const dav = caldav({ appleId: account.apple_id, password }, fetch, davBase());
		const calendars = (await dav.calendars(account.home_url)).filter((calendar) => calendar.events);
		await saveCalendarList(supabase, account.id, account.household_id, calendars);
		return null;
	} catch (problem) {
		if (problem instanceof DavError) return CONNECT_PROBLEMS[problem.problem];
		throw problem;
	}
}

/**
 * Saves which of an account's calendars come in, and which are private. A calendar taken out
 * loses its plans (the home base calendar's stay, as plans of their own); one made private (or
 * shared again) changes who sees its plans straight away. The home base calendar and the dinners
 * calendar can't be private.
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
		.select('id, chosen, private, home_base, dinners')
		.eq('account_id', accountId)
		.eq('profile_id', me);
	if (error) dbError(error);

	const jobs: PromiseLike<{ error: unknown }>[] = [];
	for (const source of data ?? []) {
		const choice = choices.find((each) => each.id === source.id);
		if (!choice) continue;
		const wantsPrivate = choice.private && !source.dinners && !(source.home_base && choice.chosen);
		if (choice.chosen === source.chosen && wantsPrivate === source.private) continue;
		const update: Record<string, unknown> = { chosen: choice.chosen, private: wantsPrivate };
		if (choice.chosen && !source.chosen) Object.assign(update, { synced_at: null, problem: null });
		if (!choice.chosen && source.chosen) {
			// Taken out: its plans go, and it starts afresh if it's put back. The database keeps the
			// home's plans if it was the home base calendar (release_home_base_plans).
			Object.assign(update, {
				home_base: false,
				ctag: null,
				window_from: null,
				synced_at: null,
				problem: null
			});
			const { error: sourceError } = await supabase
				.from('calendar_sources')
				.update(update)
				.eq('id', source.id);
			if (sourceError) dbError(sourceError);
			jobs.push(adminClient().from('plans').delete().eq('calendar_id', source.id));
			jobs.push(adminClient().from('calendar_files').delete().eq('source_id', source.id));
			continue;
		}
		if (wantsPrivate !== source.private) {
			jobs.push(
				adminClient()
					.from('plans')
					.update({ private_to: wantsPrivate ? me : null })
					.eq('calendar_id', source.id)
			);
			// Only me events are never shared: friends' homes invited before come off.
			if (wantsPrivate)
				jobs.push(adminClient().rpc('forget_invites_to_calendar', { source: source.id }));
		}
		jobs.push(supabase.from('calendar_sources').update(update).eq('id', source.id));
	}
	for (const result of await Promise.all(jobs)) {
		if (result.error) dbError(result.error as { message: string });
	}
}

/**
 * Makes one of your calendars the home base calendar (or none): every plan the home has coming
 * up is written there, and new plans go there from now on. It's brought in and shared with the
 * home. Only one per home: if it's someone else's, they change it.
 */
export async function setHomeBase(
	locals: App.Locals,
	sourceId: string | null
): Promise<{ message?: string; queued?: number }> {
	const { supabase } = locals;
	if (!supabase || !calendarSyncReady()) return {};
	const me = myId(locals);
	const household = await getHouseholdId(locals);
	const { data: current, error } = await supabase
		.from('calendar_sources')
		.select('id, profile_id, alert_minutes')
		.eq('household_id', household)
		.eq('home_base', true)
		.maybeSingle();
	if (error) dbError(error);
	if (current && current.profile_id !== me)
		return { message: 'Only the calendar’s owner can change this.' };
	if (current?.id === sourceId) return {};

	let target: { id: string; writable: boolean | null } | null = null;
	if (sourceId) {
		const { data, error: targetError } = await supabase
			.from('calendar_sources')
			.select('id, writable')
			.eq('id', sourceId)
			.eq('profile_id', me)
			.maybeSingle();
		if (targetError) dbError(targetError);
		if (!data) return { message: 'That calendar isn’t one of yours.' };
		if (data.writable === false)
			return {
				message: 'That calendar is shared with you read-only, so home base can’t add to it.'
			};
		target = data;
	}

	if (current) {
		const { error: clearError } = await supabase
			.from('calendar_sources')
			.update({ home_base: false })
			.eq('id', current.id);
		if (clearError) dbError(clearError);
	}
	if (!target) return {};
	const { error: setError } = await supabase
		.from('calendar_sources')
		.update({
			home_base: true,
			chosen: true,
			private: false,
			problem: null,
			// The default alert moves with the job, so changing calendars doesn't lose it.
			...(current ? { alert_minutes: current.alert_minutes } : {})
		})
		.eq('id', target.id);
	if (setError) dbError(setError);
	// Its events (made in Calendar) come in as the home's plans, shared with everyone.
	await adminClient().from('plans').update({ private_to: null }).eq('calendar_id', target.id);
	const { data: queued, error: queueError } = await adminClient().rpc('queue_home_plans', {
		source: target.id
	});
	if (queueError) dbError(queueError);
	return { queued: (queued as number | null) ?? 0 };
}

/**
 * Sets the default alert (minutes before, null for none) for plans added to the home base
 * calendar from now on. Events already there keep the alerts they have: someone may have changed
 * or removed them in Calendar.
 */
export async function setDefaultAlert(
	locals: App.Locals,
	minutes: number | null
): Promise<{ message?: string }> {
	const { supabase } = locals;
	if (!supabase || !calendarSyncReady()) return {};
	const { data, error } = await supabase
		.from('calendar_sources')
		.update({ alert_minutes: minutes })
		.eq('household_id', await getHouseholdId(locals))
		.eq('profile_id', myId(locals))
		.eq('home_base', true)
		.select('id');
	if (error) dbError(error);
	return data?.length ? {} : { message: 'Only the default calendar’s owner can change this.' };
}

/**
 * Makes one of your calendars the dinners calendar (or none). The database does the rest
 * (switch_dinners_calendar): dinners coming up are queued for a calendar that's picked, and taken
 * out of one that's let go. Only one per home: if it's someone else's, they change it.
 */
export async function setDinners(
	locals: App.Locals,
	sourceId: string | null
): Promise<{ message?: string }> {
	const { supabase } = locals;
	if (!supabase || !calendarSyncReady()) return {};
	const me = myId(locals);
	const { data: current, error } = await supabase
		.from('calendar_sources')
		.select('id, profile_id')
		.eq('household_id', await getHouseholdId(locals))
		.eq('dinners', true)
		.maybeSingle();
	if (error) dbError(error);
	if (current && current.profile_id !== me)
		return { message: 'Only the calendar’s owner can change this.' };
	if ((current?.id ?? null) === sourceId) return {};

	if (sourceId) {
		const { data: target, error: targetError } = await supabase
			.from('calendar_sources')
			.select('id, chosen, private, writable')
			.eq('id', sourceId)
			.eq('profile_id', me)
			.maybeSingle();
		if (targetError) dbError(targetError);
		if (!target) return { message: 'That calendar isn’t one of yours.' };
		if (target.writable === false)
			return {
				message: 'That calendar is shared with you read-only, so home base can’t add to it.'
			};
		if (target.chosen && target.private)
			return { message: 'That calendar is set to Only me. Turn that off first.' };
	}

	if (current) {
		const { error: clearError } = await supabase
			.from('calendar_sources')
			.update({ dinners: false })
			.eq('id', current.id);
		if (clearError) dbError(clearError);
	}
	if (!sourceId) return {};
	const { error: setError } = await supabase
		.from('calendar_sources')
		.update({ dinners: true, private: false, problem: null })
		.eq('id', sourceId);
	if (setError) dbError(setError);
	return {};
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

// ---------------------------------------------------------------- now, rather than on the schedule

/** Your changes out and your calendars in, now (Sync now). */
export async function syncMine(locals: App.Locals) {
	if (!locals.supabase) return null;
	const household = await getHouseholdId(locals);
	// Smaller than a scheduled run: this request has already read the calendar list.
	const sent = await flushOutbox({ householdId: household, limit: 2 });
	const synced = await syncDue({ profileId: myId(locals), limit: 2, budget: 4, force: true });
	return { ...synced, sent: sent.sent };
}

/** After a plan or a dinner is saved: send it to its calendar straight away, behind the response. */
export function sendPlanChanges(locals: App.Locals) {
	if (!locals.supabase || !locals.householdId || !calendarSyncReady()) return null;
	return flushOutbox({ householdId: locals.householdId, limit: 3 });
}
