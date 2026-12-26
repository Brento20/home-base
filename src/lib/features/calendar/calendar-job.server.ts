import type { SupabaseClient } from '@supabase/supabase-js';
import { caldav, type DavProblem, type EventFile } from './caldav.js';
import { adminClient, calendarSyncReady, davBase, openPassword } from './calendar-env.server.js';
import { isDinnerEvent, pushDinner, type DinnerStore } from './dinner-push.js';
import { sameEvent } from './lookalike.js';
import { tidyPlace } from '#lib/features/plans/place.js';
import { pinOf, planFromEvent } from './plan-fields.js';
import { pushChange, type OutboxItem, type PushStore } from './push.js';
import { readFile, syncCalendar, windowFor, type ReadFile, type SyncStore } from './sync.js';

/**
 * The calendar sync job (steps 3 and 4 of the calendar plan): every 5 minutes, and straight
 * after a plan is saved, it sends what changed in home base to iCloud (the outbox) and brings
 * in what changed in the calendars. It runs with the project's secret key, since nobody is
 * signed in, and touches only calendars, their files, the outbox, plans and planned dinners.
 *
 * Each run reads and writes only a few events (`budget`), so it stays inside a Worker's 10 ms of
 * CPU; anything left waits for the next run.
 */

/** How often the job runs (wrangler.jsonc › triggers), less a little, so each run finds its calendars due. */
const DUE_AFTER_MS = 4 * 60_000;
/** A change iCloud keeps refusing for a day (about 300 tries) is given up on. */
const MAX_ATTEMPTS = 300;

const SOURCE_PROBLEMS: Record<DavProblem, string> = {
	'signed-out': 'Paused. Enter a new password.',
	unreachable: 'Couldn’t reach iCloud. Retrying soon.',
	gone: 'No longer in iCloud.',
	conflict: 'Couldn’t sync. Retrying soon.',
	refused: 'Couldn’t sync. Retrying soon.'
};

interface Account {
	id: string;
	sealed_password: string;
	apple_id: string;
	status: string;
	profile_id: string;
}

interface SourceRow {
	id: string;
	url: string;
	ctag: string | null;
	window_from: string | null;
	household_id: string;
	profile_id: string;
	private: boolean;
	home_base: boolean;
	alert_minutes: number | null;
	account: Account;
	household: { time_zone: string } | null;
}

const SOURCE_COLUMNS =
	'id, url, ctag, window_from, household_id, profile_id, private, home_base, alert_minutes, account:calendar_accounts!inner ( id, sealed_password, apple_id, status, profile_id ), household:households ( time_zone )';

const zoneOf = (source: SourceRow) => source.household?.time_zone ?? 'Australia/Sydney';

function check<T>(result: { data: T; error: { message: string } | null }) {
	if (result.error) throw new Error(`[calendar] ${result.error.message}`);
	return result.data;
}

/** Plans from a calendar, as the database keeps them. */
function planRows(source: SourceRow, files: ReadFile[]) {
	const rows = [];
	for (const file of files) {
		// The home's own dinners, in a calendar that also comes in: they're in home base already.
		if (isDinnerEvent(file.uid)) continue;
		for (const each of file.occurrences) {
			const fields = planFromEvent(each);
			rows.push({
				household_id: source.household_id,
				title: fields.title,
				notes: fields.notes,
				location: fields.location,
				starts_at: fields.startsAt,
				ends_at: fields.endsAt,
				all_day: fields.allDay,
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

/**
 * Plans the home made itself that are the same as events coming in (src/lib/features/calendar/
 * lookalike.ts), by the event's source_uid: plans of its own, or ones home base sent to the home
 * base calendar (whose copy there is then deleted, so iCloud doesn't have it twice either).
 */
async function lookalikes(
	db: SupabaseClient,
	source: SourceRow,
	rows: ReturnType<typeof planRows>
): Promise<Map<string, string>> {
	const twins = new Map<string, string>();
	const singles = rows.filter((row) => row.calendar_occurrence === '' && !row.private_to);
	if (!singles.length) return twins;
	const candidates = (check(
		await db
			.from('plans')
			.select(
				'id, title, location, starts_at, all_day, calendar_id, calendar_href, calendar_occurrence, calendar_sources ( home_base )'
			)
			.eq('household_id', source.household_id)
			.is('private_to', null)
			.in('starts_at', [...new Set(singles.map((row) => row.starts_at))])
	) ?? []) as unknown as {
		id: string;
		title: string;
		location: string;
		starts_at: string;
		all_day: boolean;
		calendar_id: string | null;
		calendar_href: string | null;
		calendar_occurrence: string | null;
		calendar_sources: { home_base: boolean } | null;
	}[];
	const open = candidates.filter(
		(plan) =>
			plan.calendar_id === null ||
			(plan.calendar_id !== source.id &&
				plan.calendar_occurrence === '' &&
				plan.calendar_sources?.home_base)
	);
	const taken = new Set<string>();
	const sentCopies: { id: string; source: string; href: string }[] = [];
	for (const row of singles) {
		const twin = open.find(
			(plan) =>
				!taken.has(plan.id) &&
				sameEvent(
					{
						title: plan.title,
						location: plan.location,
						startsAt: plan.starts_at,
						allDay: plan.all_day
					},
					{ title: row.title, location: row.location, startsAt: row.starts_at, allDay: row.all_day }
				)
		);
		if (!twin) continue;
		taken.add(twin.id);
		twins.set(row.source_uid, twin.id);
		if (twin.calendar_id && twin.calendar_href)
			sentCopies.push({ id: twin.id, source: twin.calendar_id, href: twin.calendar_href });
	}
	if (!twins.size) return twins;
	// Nothing still waiting to go to the home base calendar for these plans, and the copies
	// already there are deleted.
	check(
		await db
			.from('calendar_outbox')
			.delete()
			.in('plan_id', [...twins.values()])
			.eq('action', 'put')
	);
	if (sentCopies.length) {
		const files = (check(
			await db
				.from('calendar_files')
				.select('source_id, href, etag')
				.in(
					'href',
					sentCopies.map((copy) => copy.href)
				)
		) ?? []) as { source_id: string; href: string; etag: string }[];
		check(
			await db.from('calendar_outbox').insert(
				sentCopies.map((copy) => ({
					household_id: source.household_id,
					source_id: copy.source,
					action: 'delete',
					href: copy.href,
					etag:
						files.find((file) => file.source_id === copy.source && file.href === copy.href)?.etag ||
						null
				}))
			)
		);
	}
	return twins;
}

interface ExistingPlan {
	id: string;
	source_uid: string;
	calendar_id: string | null;
	calendar_href: string | null;
	calendar_occurrence: string | null;
	title: string;
	notes: string;
	location: string;
	starts_at: string;
	ends_at: string | null;
	all_day: boolean;
	private_to: string | null;
}

const sameTime = (a: string | null, b: string | null) =>
	a === b || (a !== null && b !== null && Date.parse(a) === Date.parse(b));

/** Whether a plan already says what the event does, from the same calendar. */
function unchanged(plan: ExistingPlan, row: ReturnType<typeof planRows>[number]) {
	return (
		plan.calendar_id === row.calendar_id &&
		plan.calendar_href === row.calendar_href &&
		plan.calendar_occurrence === row.calendar_occurrence &&
		plan.title === row.title &&
		plan.notes === row.notes &&
		plan.location === row.location &&
		plan.all_day === row.all_day &&
		plan.private_to === row.private_to &&
		sameTime(plan.starts_at, row.starts_at) &&
		sameTime(plan.ends_at, row.ends_at)
	);
}

/** Saves events read from a calendar and makes their plans match (sync, and a push that lost). */
async function saveFiles(db: SupabaseClient, source: SourceRow, files: ReadFile[]) {
	if (!files.length) return;
	const keys = files.map((file) => file.key);
	const rows = planRows(source, files);
	const uids = rows.map((row) => row.source_uid).filter(Boolean);

	// What's there already: this calendar's plans for these events, and any plan in the home
	// with the same event (an earlier import, or someone else's calendar).
	const [mine, matching] = await Promise.all([
		db
			.from('plans')
			.select('id, source_uid')
			.eq('calendar_id', source.id)
			.in('calendar_href', keys),
		uids.length
			? db
					.from('plans')
					.select(
						'id, source_uid, calendar_id, calendar_href, calendar_occurrence, title, notes, location, starts_at, ends_at, all_day, private_to'
					)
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
		((check(matching) ?? []) as unknown as ExistingPlan[]).map((plan) => [plan.source_uid, plan])
	);
	const twins = await lookalikes(db, source, rows);
	const updates = [];
	const inserts = [];
	const copies: string[] = [];
	for (const row of rows) {
		const found = existing.get(row.source_uid);
		const twin = twins.get(row.source_uid);
		if (twin && (!found || found.calendar_id === source.id)) {
			// The same thing, added in home base too: the event takes that plan over, and a copy
			// brought in before goes.
			if (found && found.id !== twin) copies.push(found.id);
			updates.push({ id: twin, ...row });
		} else if (!found) inserts.push(row);
		else if (found.calendar_id === null || found.calendar_id === source.id) {
			// Only a plan that changed is written: every write tells the home's phones to reload.
			if (!unchanged(found, row)) updates.push({ id: found.id, ...row });
		}
		// Otherwise another calendar in the home already brings this event in.
	}
	if (copies.length) check(await db.from('plans').delete().in('id', copies));
	if (updates.length) check(await db.from('plans').upsert(updates, { onConflict: 'id' }));
	if (inserts.length)
		check(
			await db
				.from('plans')
				.upsert(inserts, { onConflict: 'calendar_id,calendar_href,calendar_occurrence' })
		);

	check(
		await db.from('calendar_files').upsert(
			files.map((file) => ({
				source_id: source.id,
				href: file.key,
				etag: file.etag,
				uid: file.uid,
				ics: file.ics,
				ends_at: file.endsAt
			})),
			{ onConflict: 'source_id,href' }
		)
	);
}

/** The database as sync's store, for one calendar. */
function syncStore(db: SupabaseClient, source: SourceRow): SyncStore {
	return {
		async savedFiles(sourceId) {
			const rows = check(
				await db.from('calendar_files').select('href, etag, ends_at').eq('source_id', sourceId)
			);
			return (rows ?? []).map((row) => ({ key: row.href, etag: row.etag, endsAt: row.ends_at }));
		},

		async saveFiles(sourceId, files) {
			// An event with a change from home base still on its way is left for that change to
			// settle (newer wins), rather than overwritten here first.
			const waiting = check(
				await db
					.from('calendar_outbox')
					.select('href, plan:plans ( calendar_href )')
					.eq('source_id', sourceId)
			) as unknown as { href: string | null; plan: { calendar_href: string | null } | null }[];
			const busy = new Set(waiting.map((item) => item.href ?? item.plan?.calendar_href));
			await saveFiles(
				db,
				source,
				files.filter((file) => !busy.has(file.key))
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

/** The database as the push's store, for one calendar. */
function pushStore(db: SupabaseClient, source: SourceRow, now: Date): PushStore {
	return {
		async plan(planId) {
			const row = check(
				await db
					.from('plans')
					.select(
						'id, title, notes, location, starts_at, ends_at, all_day, source_uid, calendar_href, place'
					)
					.eq('id', planId)
					.maybeSingle()
			);
			return row
				? {
						id: row.id,
						title: row.title,
						notes: row.notes,
						location: row.location,
						startsAt: new Date(row.starts_at).toISOString(),
						endsAt: row.ends_at ? new Date(row.ends_at).toISOString() : null,
						allDay: row.all_day,
						sourceUid: row.source_uid,
						calendarHref: row.calendar_href,
						// A hidden surprise's place isn't on this row, so its pin gives nothing away.
						pin: pinOf(tidyPlace(row.place), row.location)
					}
				: null;
		},

		async file(sourceId, key) {
			return check(
				await db
					.from('calendar_files')
					.select('etag, ics')
					.eq('source_id', sourceId)
					.eq('href', key)
					.maybeSingle()
			);
		},

		async written(item, plan, event) {
			const read = readFile(
				{ href: event.key, etag: event.etag ?? '', data: event.ics },
				{ timeZone: zoneOf(source), ...windowFor(zoneOf(source), now) }
			);
			check(
				await db
					.from('plans')
					.update({
						calendar_id: item.sourceId,
						calendar_href: event.key,
						calendar_occurrence: '',
						source_uid: event.uid
					})
					.eq('id', plan.id)
			);
			// With no version from iCloud, the next sync reads it back once (an echo, harmless).
			check(
				await db.from('calendar_files').upsert(
					{
						source_id: item.sourceId,
						href: event.key,
						etag: event.etag ?? '',
						uid: event.uid,
						ics: event.ics,
						ends_at: read.endsAt
					},
					{ onConflict: 'source_id,href' }
				)
			);
		},

		async writtenDay(item, event) {
			const read = readFile(
				{ href: event.key, etag: event.etag ?? '', data: event.ics },
				{ timeZone: zoneOf(source), ...windowFor(zoneOf(source), now) }
			);
			check(
				await db
					.from('calendar_files')
					.update({ etag: event.etag ?? '', ics: event.ics, ends_at: read.endsAt })
					.eq('source_id', item.sourceId)
					.eq('href', event.key)
			);
		},

		async reread(item, key, replaced) {
			// No version, so the next sync reads the whole series and brings in every day of it. The
			// copy stays as home base last read it: another day's change still waiting is weighed
			// against that.
			check(
				await db
					.from('calendar_files')
					.update({ etag: '' })
					.eq('source_id', item.sourceId)
					.eq('href', key)
			);
			check(await db.from('calendar_sources').update({ ctag: null }).eq('id', item.sourceId));
			// Its page says so for a week. A deleted day only comes back with that sync, so has no note.
			if (replaced !== 'edit' || !item.planId) return;
			const { error } = await db
				.from('plans')
				.update({ calendar_kept: replaced, calendar_kept_at: now.toISOString() })
				.eq('id', item.planId);
			if (error) console.error('[calendar] noting a kept change', error.message);
		},

		async removed(item) {
			check(
				await db
					.from('calendar_files')
					.delete()
					.eq('source_id', item.sourceId)
					.eq('href', item.key!)
			);
		},

		async keepTheirs(item, file: EventFile, replaced) {
			const window = windowFor(zoneOf(source), now);
			const read = readFile(file, { timeZone: zoneOf(source), ...window });
			await saveFiles(db, source, [read]);
			// Its page says so for a week (calendar-note.ts). Only a note: sync carries on without it.
			if (!replaced) return;
			const { error } = await db
				.from('plans')
				.update({ calendar_kept: replaced, calendar_kept_at: now.toISOString() })
				.eq('calendar_id', source.id)
				.eq('calendar_href', read.key);
			if (error) console.error('[calendar] noting a kept change', error.message);
		}
	};
}

/** The database as a dinner's push store, for the dinners calendar. */
function dinnerStore(db: SupabaseClient, source: SourceRow): DinnerStore {
	return {
		async dinner(taskId) {
			const row = check(
				await db
					.from('tasks')
					.select(
						'id, due_on, due_time, title:recipe->>title, cook:profiles!tasks_assignee_id_fkey ( display_name )'
					)
					.eq('id', taskId)
					.not('recipe_id', 'is', null)
					.maybeSingle()
			) as unknown as {
				id: string;
				due_on: string | null;
				due_time: string | null;
				title: string;
				cook: { display_name: string } | null;
			} | null;
			return row?.due_on
				? {
						id: row.id,
						title: row.title,
						cook: row.cook?.display_name ?? null,
						dueOn: row.due_on,
						dueTime: row.due_time?.slice(0, 5) ?? null
					}
				: null;
		},

		async file(taskId) {
			return check(
				await db
					.from('calendar_dinners')
					.select('etag, ics')
					.eq('source_id', source.id)
					.eq('task_id', taskId)
					.maybeSingle()
			);
		},

		async written(taskId, event) {
			check(
				await db.from('calendar_dinners').upsert(
					{
						source_id: source.id,
						task_id: taskId,
						href: event.key,
						etag: event.etag ?? '',
						ics: event.ics,
						ends_at: event.endsAt
					},
					{ onConflict: 'source_id,task_id' }
				)
			);
		},

		async removed(key) {
			check(await db.from('calendar_dinners').delete().eq('source_id', source.id).eq('href', key));
		}
	};
}

/** Stops an account until its password is put in again, and tells its owner (once). */
async function signOut(db: SupabaseClient, account: Account) {
	const stopped = check(
		await db
			.from('calendar_accounts')
			.update({ status: 'signed_out' })
			.eq('id', account.id)
			.eq('status', 'ok')
			.select('id')
	);
	if (!stopped?.length) return;
	await db.from('notifications').insert({
		profile_id: account.profile_id,
		kind: 'plan_calendar_stopped',
		actor_name: 'home base',
		actor_initials: 'hb',
		subject: account.apple_id.slice(0, 160),
		url: '/profile/preferences/calendars'
	});
}

export interface JobSummary {
	sent: number;
	calendars: number;
	read: number;
	removed: number;
	problems: number;
}

const emptySummary = (): JobSummary => ({
	sent: 0,
	calendars: 0,
	read: 0,
	removed: 0,
	problems: 0
});

interface OutboxRow {
	id: string;
	kind: 'plan' | 'dinner';
	action: 'put' | 'delete';
	plan_id: string | null;
	task_id: string | null;
	href: string | null;
	etag: string | null;
	occurrence: string;
	changed_at: string;
	attempts: number;
	source: SourceRow;
}

/**
 * Sends waiting changes to iCloud, oldest first: a home's (after a save), or anyone's (the
 * job). Up to `limit` of them.
 */
export async function flushOutbox({
	householdId,
	limit = 3,
	now = new Date()
}: { householdId?: string; limit?: number; now?: Date } = {}): Promise<JobSummary> {
	const summary = emptySummary();
	if (!calendarSyncReady()) return summary;
	const db = adminClient();
	let query = db
		.from('calendar_outbox')
		.select(
			`id, kind, action, plan_id, task_id, href, etag, occurrence, changed_at, attempts, source:calendar_sources!inner ( ${SOURCE_COLUMNS} )`
		)
		.eq('source.account.status', 'ok');
	if (householdId) query = query.eq('household_id', householdId);
	const rows = check(await query.order('changed_at').limit(limit)) as unknown as OutboxRow[];

	for (const row of rows) {
		const source = row.source;
		const item: OutboxItem = {
			id: row.id,
			action: row.action,
			sourceId: source.id,
			sourceUrl: source.url,
			planId: row.plan_id,
			key: row.href,
			etag: row.etag,
			occurrence: row.occurrence,
			changedAt: row.changed_at,
			alertMinutes: source.home_base ? source.alert_minutes : null
		};
		// Done with it, unless someone changed the plan again meanwhile (that's newer: it stays).
		const finish = () =>
			db.from('calendar_outbox').delete().eq('id', row.id).eq('changed_at', row.changed_at);

		const password = await openPassword(source.account.sealed_password, source.account.id);
		if (!password) {
			await signOut(db, source.account);
			summary.problems += 1;
			continue;
		}
		const dav = caldav({ appleId: source.account.apple_id, password }, fetch, davBase());
		const options = { timeZone: zoneOf(source), now };
		const outcome =
			row.kind === 'dinner'
				? await pushDinner({ ...item, taskId: row.task_id }, dav, dinnerStore(db, source), options)
				: await pushChange(item, dav, pushStore(db, source, now), options);
		if (outcome.kind !== 'problem') {
			if (outcome.kind === 'sent') summary.sent += 1;
			// Sync clears an old problem, but the dinners calendar may not be one that comes in.
			if (outcome.kind === 'sent' && row.kind === 'dinner')
				await db
					.from('calendar_sources')
					.update({ problem: null })
					.eq('id', source.id)
					.not('problem', 'is', null);
			await finish();
			continue;
		}
		summary.problems += 1;
		if (outcome.problem === 'signed-out') {
			await signOut(db, source.account);
		} else if (outcome.problem === 'refused' || row.attempts + 1 >= MAX_ATTEMPTS) {
			// A calendar shared read-only, or something iCloud won't take: say so and let it go.
			await db
				.from('calendar_sources')
				.update({ problem: 'iCloud didn’t accept a change from home base.' })
				.eq('id', source.id);
			await finish();
		} else {
			await db
				.from('calendar_outbox')
				.update({ attempts: row.attempts + 1 })
				.eq('id', row.id);
		}
	}
	return summary;
}

/**
 * Brings in the calendars most overdue (or just yours, `profileId`), reading at most `budget`
 * events between them.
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
} = {}): Promise<JobSummary> {
	const summary = emptySummary();
	if (!calendarSyncReady()) return summary;
	const db = adminClient();

	let query = db
		.from('calendar_sources')
		.select(SOURCE_COLUMNS)
		.eq('chosen', true)
		.eq('account.status', 'ok');
	if (!force)
		query = query.or(
			`synced_at.is.null,synced_at.lt.${new Date(now.getTime() - DUE_AFTER_MS).toISOString()}`
		);
	if (profileId) query = query.eq('profile_id', profileId);
	const sources = check(
		await query.order('synced_at', { nullsFirst: true }).limit(limit)
	) as unknown as SourceRow[];

	let left = budget;
	for (const source of sources) {
		summary.calendars += 1;
		const update = (fields: Record<string, unknown>) =>
			db.from('calendar_sources').update(fields).eq('id', source.id);
		const password = await openPassword(source.account.sealed_password, source.account.id);
		if (!password) {
			// Sealed with another key: only putting the password in again can fix it.
			await signOut(db, source.account);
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
				timeZone: zoneOf(source)
			},
			dav,
			syncStore(db, source),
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
			if (outcome.problem === 'signed-out') await signOut(db, source.account);
			await update({ synced_at: now.toISOString(), problem: SOURCE_PROBLEMS[outcome.problem] });
		}
		if (left <= 0) break;
	}
	return summary;
}

/** One scheduled run: what changed here goes out first, then what changed in the calendars comes in. */
export async function runCalendarJob(now = new Date()): Promise<JobSummary> {
	// Surprises whose time has come are revealed first, so their real names go out with this run.
	const { error: revealError } = await adminClient().rpc('reveal_due_surprises');
	if (revealError && revealError.code !== 'PGRST202')
		console.error('[calendar job] revealing surprises', revealError.message);
	const sent = await flushOutbox({ limit: 4, now });
	const synced = await syncDue({ now, budget: Math.max(2, 6 - sent.sent) });
	return {
		...synced,
		sent: sent.sent,
		problems: sent.problems + synced.problems
	};
}
