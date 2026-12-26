import { alertOffsets } from './alerts.js';
import { DavError, type CalDav, type EventFile } from './caldav.js';
import { readEvent, writeEvent, type MapPin } from './ical-event.js';
import { eventFromPlan, planFromEvent, samePlan, type PlanFields } from './plan-fields.js';
import { eventKey } from './sync.js';

/**
 * Sending one change made in home base to iCloud (step 4 of the calendar plan), kept apart from
 * the database and from iCloud so tests can run it against stand-ins of both.
 *
 * A changed plan is written over the version home base last read, so iCloud refuses if the
 * event changed in Calendar meanwhile (412). Then the newer change wins: if the Calendar edit
 * came after the change here, it's kept and brought in; otherwise the change here is written
 * over it, keeping whatever of the Calendar edit it didn't touch. A new plan is written as a
 * new event in the home base calendar. A deleted plan deletes its event, unless the event was
 * changed in Calendar after the delete, when it comes back.
 */

export interface OutboxItem {
	id: string;
	action: 'put' | 'delete';
	/** The calendar it goes to. */
	sourceId: string;
	sourceUrl: string;
	planId: string | null;
	/** A deleted event's address (as `eventKey` spells it) and the version it was deleted at. */
	key: string | null;
	etag: string | null;
	/** When the person made the change. */
	changedAt: string;
	/** The home base calendar's default alert, in minutes before; null for none. */
	alertMinutes: number | null;
}

export interface PushPlan extends PlanFields {
	id: string;
	sourceUid: string | null;
	/** Its event's address, once it has one. */
	calendarHref: string | null;
	/** Its place's map pin, when it has one. */
	pin?: MapPin | null;
}

export interface WrittenEvent {
	key: string;
	uid: string;
	etag: string | null;
	ics: string;
}

/** What was done here that a newer change in Calendar replaced. */
export type Replaced = 'edit' | 'delete';

/** Where the push keeps what it reads and writes (the database, or a stand-in). */
export interface PushStore {
	plan(planId: string): Promise<PushPlan | null>;
	/** The event's file as last read or written. */
	file(sourceId: string, key: string): Promise<{ etag: string; ics: string } | null>;
	/** The plan is now this event. */
	written(item: OutboxItem, plan: PushPlan, event: WrittenEvent): Promise<void>;
	/** The event is gone from the calendar. */
	removed(item: OutboxItem): Promise<void>;
	/**
	 * The calendar's version won: keep it, as sync would bring it in. `replaced` is what it undid
	 * here, for the plan's note, or null when both sides said the same.
	 */
	keepTheirs(item: OutboxItem, file: EventFile, replaced: Replaced | null): Promise<void>;
}

export type PushOutcome =
	| { kind: 'sent' }
	| { kind: 'unchanged' }
	| { kind: 'kept-theirs' }
	| { kind: 'gone' }
	| { kind: 'problem'; problem: DavError['problem'] };

/** An event's address from its key, against the calendar it's in. */
export const hrefOf = (key: string, calendarUrl: string) => new URL(key, calendarUrl).toString();

/** Whether the calendar's version was changed after the change made here. */
function theirsIsNewer(file: EventFile, changedAt: string) {
	const modified = readEvent(file.data, { timeZone: 'UTC' })?.lastModified;
	return (
		modified !== null && modified !== undefined && Date.parse(modified) > Date.parse(changedAt)
	);
}

async function putPlan(
	item: OutboxItem,
	dav: CalDav,
	store: PushStore,
	{ timeZone, now }: { timeZone: string; now: Date }
): Promise<PushOutcome> {
	const plan = await store.plan(item.planId!);
	if (!plan) return { kind: 'gone' };

	const key = plan.calendarHref ?? eventKey(hrefOf(`${plan.id}.ics`, item.sourceUrl));
	const href = hrefOf(key, item.sourceUrl);
	const saved = plan.calendarHref ? await store.file(item.sourceId, key) : null;
	const uidFor = (original: string | null) =>
		(original && readEvent(original, { timeZone })?.uid) ||
		plan.sourceUid ||
		`${plan.id}@home-base`;

	/** Writes the plan over `original` (the event as it stands), or as a new event. */
	const write = async (original: string | null, etag: string | null) => {
		const current = original ? readEvent(original, { timeZone }) : null;
		const uid = uidFor(original);
		const ics = writeEvent(eventFromPlan(plan, uid, current, plan.pin), {
			timeZone,
			original: original ?? undefined,
			alert: alertOffsets(item.alertMinutes),
			now
		});
		if (original !== null && ics === original) return null;
		const { etag: newEtag } = await dav.put(href, ics, etag);
		return { key, uid, etag: newEtag, ics };
	};

	try {
		try {
			const event = await write(saved?.ics ?? null, saved?.etag || null);
			if (!event) return { kind: 'unchanged' };
			await store.written(item, plan, event);
			return { kind: 'sent' };
		} catch (problem) {
			if (
				!(problem instanceof DavError) ||
				(problem.problem !== 'conflict' && problem.problem !== 'gone')
			)
				throw problem;
			// Changed or deleted in Calendar since home base last read it.
			const [theirs] = await dav.events(item.sourceUrl, [href]);
			if (theirs && theirsIsNewer(theirs, item.changedAt)) {
				const event = readEvent(theirs.data, { timeZone });
				const same = event !== null && samePlan(plan, planFromEvent(event));
				await store.keepTheirs(item, theirs, same ? null : 'edit');
				return { kind: 'kept-theirs' };
			}
			// The change here is newer: over theirs, or as the event again if it was deleted.
			const event = await write(theirs?.data ?? null, theirs?.etag ?? null);
			if (!event) {
				await store.keepTheirs(item, theirs!, null);
				return { kind: 'kept-theirs' };
			}
			await store.written(item, plan, event);
			return { kind: 'sent' };
		}
	} catch (problem) {
		if (problem instanceof DavError) return { kind: 'problem', problem: problem.problem };
		throw problem;
	}
}

async function deleteEvent(item: OutboxItem, dav: CalDav, store: PushStore): Promise<PushOutcome> {
	const href = hrefOf(item.key!, item.sourceUrl);
	try {
		try {
			await dav.remove(href, item.etag || null);
		} catch (problem) {
			if (!(problem instanceof DavError)) throw problem;
			if (problem.problem === 'gone') {
				await store.removed(item);
				return { kind: 'gone' };
			}
			if (problem.problem !== 'conflict') throw problem;
			const [theirs] = await dav.events(item.sourceUrl, [href]);
			if (theirs && theirsIsNewer(theirs, item.changedAt)) {
				// Changed in Calendar after it was deleted here: it stays, and comes back.
				await store.keepTheirs(item, theirs, 'delete');
				return { kind: 'kept-theirs' };
			}
			if (theirs) await dav.remove(href, theirs.etag);
		}
		await store.removed(item);
		return { kind: 'sent' };
	} catch (problem) {
		if (problem instanceof DavError) return { kind: 'problem', problem: problem.problem };
		throw problem;
	}
}

/** Sends one waiting change. Problems with iCloud come back as an outcome. */
export function pushChange(
	item: OutboxItem,
	dav: CalDav,
	store: PushStore,
	options: { timeZone: string; now?: Date }
): Promise<PushOutcome> {
	const now = options.now ?? new Date();
	return item.action === 'put'
		? putPlan(item, dav, store, { timeZone: options.timeZone, now })
		: deleteEvent(item, dav, store);
}
