import { DEFAULT_DINNER_TIME } from '#lib/features/recipes/recipe.js';
import { DavError, type CalDav } from './caldav.js';
import {
	instantIn,
	readEvent,
	writeEvent,
	type EventFields,
	type ReadEvent
} from './ical-event.js';
import { hrefOf, type OutboxItem, type PushOutcome } from './push.js';
import { eventKey } from './sync.js';

/**
 * Sending a planned dinner to the dinners calendar: "Dinner: Chicken laksa (Chris cooking)" at
 * the dinner's time. One way only, so unlike a plan (push.ts) home base always wins the title and
 * time. Anything else on the event (an alert or a note somebody added in Calendar) is kept.
 */

export interface Dinner {
	id: string;
	title: string;
	/** Who's cooking, or null when nobody's down for it. */
	cook: string | null;
	dueOn: string;
	/** 'HH:MM' where the home is, or null for no set time. */
	dueTime: string | null;
}

export type DinnerItem = Pick<OutboxItem, 'action' | 'sourceUrl' | 'key' | 'etag'> & {
	taskId: string | null;
};

export interface WrittenDinner {
	key: string;
	etag: string | null;
	ics: string;
	endsAt: string;
}

/** Where the push keeps what it reads and writes (the database, or a stand-in). */
export interface DinnerStore {
	dinner(taskId: string): Promise<Dinner | null>;
	/** The dinner's event as last written. */
	file(taskId: string): Promise<{ etag: string; ics: string } | null>;
	written(taskId: string, event: WrittenDinner): Promise<void>;
	removed(key: string): Promise<void>;
}

const HOUR = 3_600_000;

const dinnerUid = (taskId: string) => `dinner-${taskId}@home-base`;

/** Whether an event is a dinner home base wrote, so sync doesn't bring it in as a plan. */
export const isDinnerEvent = (uid: string) => /^dinner-.+@home-base$/.test(uid);

/** A dinner as its event, keeping what `current` (the event as it stands) has of its own. */
export function eventFromDinner(
	dinner: Dinner,
	timeZone: string,
	current: ReadEvent | null = null
): EventFields & { endsAt: string } {
	const start = instantIn(timeZone, dinner.dueOn, dinner.dueTime ?? DEFAULT_DINNER_TIME);
	const sameStart = current && !current.allDay && Date.parse(current.startsAt) === start;
	return {
		uid: current?.uid || dinnerUid(dinner.id),
		title: `Dinner: ${dinner.title}${dinner.cook ? ` (${dinner.cook} cooking)` : ''}`,
		notes: current?.notes ?? '',
		location: current?.location ?? '',
		startsAt: new Date(start).toISOString(),
		endsAt: (sameStart && current.endsAt) || new Date(start + HOUR).toISOString(),
		allDay: false
	};
}

const clashed = (problem: unknown): problem is DavError =>
	problem instanceof DavError && (problem.problem === 'conflict' || problem.problem === 'gone');

async function putDinner(
	item: DinnerItem,
	dav: CalDav,
	store: DinnerStore,
	{ timeZone, now }: { timeZone: string; now: Date }
): Promise<PushOutcome> {
	const taskId = item.taskId!;
	const dinner = await store.dinner(taskId);
	if (!dinner) return { kind: 'gone' };
	const href = hrefOf(`dinner-${taskId}.ics`, item.sourceUrl);
	const saved = await store.file(taskId);

	const write = async (original: string | null, etag: string | null): Promise<PushOutcome> => {
		const current = original ? readEvent(original, { timeZone }) : null;
		const event = eventFromDinner(dinner, timeZone, current);
		const ics = writeEvent(event, { timeZone, original: original ?? undefined, now });
		const same = ics === original;
		const newEtag = same ? etag : (await dav.put(href, ics, etag)).etag;
		await store.written(taskId, { key: eventKey(href), etag: newEtag, ics, endsAt: event.endsAt });
		return { kind: same ? 'unchanged' : 'sent' };
	};

	try {
		return await write(saved?.ics ?? null, saved?.etag || null);
	} catch (problem) {
		if (!clashed(problem)) throw problem;
		// Changed or deleted in Calendar since: over what's there now, or as the event again.
		const [theirs] = await dav.events(item.sourceUrl, [href]);
		return write(theirs?.data ?? null, theirs?.etag ?? null);
	}
}

async function removeDinner(
	item: DinnerItem,
	dav: CalDav,
	store: DinnerStore
): Promise<PushOutcome> {
	const href = hrefOf(item.key!, item.sourceUrl);
	try {
		await dav.remove(href, item.etag || null);
	} catch (problem) {
		if (!clashed(problem)) throw problem;
		// Changed in Calendar since: the dinner's still off. Already deleted there: nothing to do.
		const [theirs] = problem.problem === 'gone' ? [] : await dav.events(item.sourceUrl, [href]);
		if (theirs) await dav.remove(href, theirs.etag);
	}
	await store.removed(item.key!);
	return { kind: 'sent' };
}

/** Sends one waiting dinner change. Problems with iCloud come back as an outcome. */
export async function pushDinner(
	item: DinnerItem,
	dav: CalDav,
	store: DinnerStore,
	{ timeZone, now = new Date() }: { timeZone: string; now?: Date }
): Promise<PushOutcome> {
	try {
		return item.action === 'put'
			? await putDinner(item, dav, store, { timeZone, now })
			: await removeDinner(item, dav, store);
	} catch (problem) {
		if (problem instanceof DavError) return { kind: 'problem', problem: problem.problem };
		throw problem;
	}
}
