import {
	PLAN_LOCATION_MAX,
	PLAN_NOTES_MAX,
	PLAN_TITLE_MAX
} from '#lib/features/plans/plan-input.js';
import { stillMeans, type Place } from '#lib/features/plans/place.js';
import type { EventFields, MapPin, ReadEvent } from './ical-event.js';

/**
 * The fields a plan and a calendar event share, and the way between them, both ways.
 *
 * Coming in, an event is fitted to a plan: a link goes at the end of the notes (plans have no
 * link of their own), a place written on several lines goes on one, and long text is cut to a
 * plan's limits. Going back out, only the fields someone actually changed are written: a field
 * that still reads as the event's would come in is kept as the event has it, so a round trip
 * never turns Apple's two-line place into one line (and loses its map pin) or copies the link
 * into the notes.
 */

export interface PlanFields {
	title: string;
	notes: string;
	location: string;
	startsAt: string;
	endsAt: string | null;
	allDay: boolean;
}

/** Notes with the event's link after them, unless the notes already have it. */
function notesWithLink(description: string, link: string | null) {
	const notes = description.trim();
	const url = link?.trim() ?? '';
	return url && !notes.includes(url) ? [notes, url].filter(Boolean).join('\n\n') : notes;
}

/** An event as a plan has it. */
export function planFromEvent(
	event: Omit<ReadEvent, 'repeats' | 'cancelled' | 'sequence' | 'pinned'>
): PlanFields {
	return {
		title: (event.title.trim() || 'Untitled').slice(0, PLAN_TITLE_MAX),
		notes: notesWithLink(event.notes, event.url).slice(0, PLAN_NOTES_MAX),
		location: event.location
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter(Boolean)
			.join(', ')
			.slice(0, PLAN_LOCATION_MAX),
		startsAt: event.startsAt,
		endsAt: event.endsAt,
		allDay: event.allDay
	};
}

const sameInstant = (a: string | null, b: string | null) =>
	a === b || (a !== null && b !== null && Date.parse(a) === Date.parse(b));

/**
 * The pin for a plan's place, while its location still means that place: one changed in Calendar
 * since leaves the old place behind on the plan.
 */
export function pinOf(place: Place | null, location: string): MapPin | null {
	if (!place?.point || !stillMeans(location, place)) return null;
	return { address: place.address, ...place.point };
}

/** Whether two plans say the same thing. */
export const samePlan = (a: PlanFields, b: PlanFields) =>
	a.title === b.title &&
	a.notes === b.notes &&
	a.location === b.location &&
	a.allDay === b.allDay &&
	sameInstant(a.startsAt, b.startsAt) &&
	sameInstant(a.endsAt, b.endsAt);

/**
 * A plan as an event to write: the plan's fields where they changed, the original's where they
 * didn't. With no original (a plan made in home base), simply the plan.
 */
export function eventFromPlan(
	plan: PlanFields,
	uid: string,
	original: ReadEvent | null,
	pin: MapPin | null = null
): EventFields {
	if (!original) return { uid, ...plan, ...(pin ? { pin } : {}) };
	const before = planFromEvent(original);
	const link = original.url?.trim() ?? '';
	let notes = original.notes;
	if (plan.notes !== before.notes) {
		// The link was only shown in the notes: it stays the event's link, not part of them.
		notes =
			link && plan.notes.endsWith(link)
				? plan.notes.slice(0, -link.length).replace(/\s+$/, '')
				: plan.notes;
	}
	const sameTimes =
		plan.allDay === before.allDay &&
		sameInstant(plan.startsAt, before.startsAt) &&
		sameInstant(plan.endsAt, before.endsAt);
	return {
		uid: original.uid || uid,
		title: plan.title === before.title ? original.title : plan.title,
		notes,
		location: plan.location === before.location ? original.location : plan.location,
		startsAt: sameTimes ? original.startsAt : plan.startsAt,
		endsAt: sameTimes ? original.endsAt : plan.endsAt,
		allDay: sameTimes ? original.allDay : plan.allDay,
		...(pin ? { pin } : {})
	};
}
