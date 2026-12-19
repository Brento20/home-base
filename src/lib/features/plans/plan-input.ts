/** Limits and the write shape for a plan, shared by the form parser and the calendar import. */
import type { Place } from './place.js';
import type { Vibe } from './vibes.js';

export const PLAN_TITLE_MAX = 160;
export const PLAN_NOTES_MAX = 2000;
export const PLAN_LOCATION_MAX = 200;
export const PLAN_LINK_MAX = 500;
export const SURPRISE_HINT_MAX = 120;

/** When a surprise reveals itself, relative to when it starts. */
export const REVEAL_WHEN = ['start', 'hour', 'morning', 'day'] as const;
export type RevealWhen = (typeof REVEAL_WHEN)[number];

export const REVEAL_LABELS: Record<RevealWhen, string> = {
	start: 'When it starts',
	hour: 'An hour before',
	morning: 'That morning',
	day: 'The evening before'
};

export interface PlanInput {
	title: string;
	notes: string;
	location: string;
	startsAt: string;
	endsAt: string | null;
	allDay: boolean;
	/** Only from the form; a calendar import leaves these out. */
	vibe?: Vibe | null;
	linkUrl?: string | null;
	/** A new surprise, or a change to one: when it reveals itself and the hint. */
	surprise?: { revealAt: string; hint: string } | null;
	/** The place as found online, when it was looked up and added. */
	place?: Place | null;
}

export type PlanField =
	'title' | 'notes' | 'location' | 'date' | 'startTime' | 'endTime' | 'link' | 'hint' | 'photo';

/** Form values as the person typed them, for refilling the form after an error. */
export interface PlanFormValues {
	title: string;
	notes: string;
	location: string;
	date: string;
	allDay: boolean;
	startTime: string;
	endTime: string;
	/** '' for everyday. */
	vibe: string;
	link: string;
	surprise: boolean;
	revealWhen: RevealWhen;
	hint: string;
	/** The found place, as JSON, once it's been added (or '' for none). */
	place: string;
}

/** What the invite says beyond the plan, for the form to offer one switch at a time. */
export interface InviteExtras {
	/** Reply by this day (YYYY-MM-DD), or ''. */
	replyBy: string;
	/** Short things worth knowing on the night: "Smart casual", "Cash only", "Table 12". */
	notes: string[];
	/** What you've been asked to bring: "A salad", "Something to drink". */
	bring: string[];
	/** It's a ticket, boarding pass or entry QR code: worth keeping to show at the door. */
	isTicket: boolean;
}
