/**
 * Quick add for plans: "dinner with Sam at Fratelli Saturday 7", a screenshot of a ticket, an
 * invite or a booking confirmation, or a link to an event's page → the plan (or plans: a
 * festival's two days, a wedding's ceremony and reception), filled into the new-plan form for a
 * person to check and save. Null when it can't be read.
 *
 * Alongside it, what the invite says that isn't the plan itself, for the form's "From the
 * invite" tray to offer: when to reply by, the dress code or "cash only", what to bring, and
 * whether it's a ticket worth keeping. And the place to look up, as a name and suburb only.
 */
import {
	fetchPage,
	fetchPhoto,
	linkIn,
	pageText,
	photoLinkIn
} from '#lib/features/recipes/recipe-page.js';
import { askForJson, textBlock, todayForPrompt, type ContentBlock } from '#lib/server/ai.js';
import { isValidDateISO, isValidTime } from '#lib/time.js';
import { eventLines, findEventData } from './event-page.js';
import type { InviteExtras, PlanFormValues } from './plan-input.js';

export type { InviteExtras };
import { suggestVibe } from './vibes.js';
import { PLAN_LOCATION_MAX, PLAN_NOTES_MAX, PLAN_TITLE_MAX } from './plan-input.js';

export interface PlanRead {
	values: PlanFormValues;
	extras: InviteExtras;
	/** More plans from the same invite (the second day, the reception), to add with it. */
	more: PlanFormValues[];
	/** What to search for the place by: its name and suburb, or '' (a home, or no place). */
	lookup: string;
	/** The page's picture, from a link (a data URL for the form to keep or drop). */
	photo: string | null;
	/** What it was read from, for the form to say. */
	source: 'text' | 'screenshot' | 'link';
}

/** How many plans one invite can make at once. */
export const MORE_PLANS_MAX = 4;
const EXTRA_MAX = 80;

/** With no time given, a plan starts at 7pm, as the form does. */
const DEFAULT_START = '19:00';

interface AiPlanPart {
	title: string;
	date: string;
	allDay: boolean;
	startTime: string;
	endTime: string;
	location: string;
	notes: string;
}

interface AiPlan {
	isPlan: boolean;
	plans: AiPlanPart[];
	lookUp: string;
	replyBy: string;
	inviteNotes: string[];
	bring: string[];
	isTicket: boolean;
}

const READING = `
- title: what it is, e.g. "Taylor Swift concert", "Dinner at Fratelli", "Flight to Melbourne",
  "Sam's birthday drinks". Not the ticket seller, the booking site or the sender.
- date and times: the event's own (when doors open if that's all it gives, else when it
  starts), in the event's local time. A date with no year is the next one from today.
- location: the venue or address, as short as it can be and still be found.
- notes: what's worth having on the night, briefly: the booking reference, the seats or
  table, a flight number. Never prices, payment details or account numbers.
- plans: usually one. More only when it's clearly separate days or parts (a two-day festival,
  a ceremony then a reception somewhere else), at most ${1 + MORE_PLANS_MAX}, the main one first.
- lookUp: the venue to search for online, as its name and suburb or city, e.g. "Fratelli
  Paradiso, Potts Point". "" for a person's home, an address with no business, or no place.
  Never a person's name.
- replyBy: YYYY-MM-DD if it asks you to RSVP or reply by a day, else "".
- inviteNotes: up to 3 short things to know that aren't in notes already: a dress code ("Smart
  casual"), "Cash only", "BYO", "Bring ID". [] if none.
- bring: what you're asked to bring, each a few words ("A salad", "Drinks"). [] if none.
- isTicket: true for a ticket, a boarding pass or a QR code to show at the door.`;

const SCREENSHOT = `
A screenshot comes with it: a ticket, an invite, a booking or confirmation email, a flight, a
message. Read the plan from it; any words with it say which part matters or add to it.`;

const PAGE = `
It's an event's web page: the page's own event details first (if it had some), then its text.
Read the plan from it.`;

const SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: ['isPlan', 'plans', 'lookUp', 'replyBy', 'inviteNotes', 'bring', 'isTicket'],
	properties: {
		isPlan: { type: 'boolean' },
		plans: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['title', 'date', 'allDay', 'startTime', 'endTime', 'location', 'notes'],
				properties: {
					title: { type: 'string' },
					date: { type: 'string' },
					allDay: { type: 'boolean' },
					startTime: { type: 'string' },
					endTime: { type: 'string' },
					location: { type: 'string' },
					notes: { type: 'string' }
				}
			}
		},
		lookUp: { type: 'string' },
		replyBy: { type: 'string' },
		inviteNotes: { type: 'array', items: { type: 'string' } },
		bring: { type: 'array', items: { type: 'string' } },
		isTicket: { type: 'boolean' }
	}
};

const tidyList = (items: unknown, max: number) =>
	(Array.isArray(items) ? items : [])
		.map((item) =>
			String(item ?? '')
				.replace(/\s+/g, ' ')
				.trim()
				.slice(0, EXTRA_MAX)
		)
		.filter(Boolean)
		.filter((item, index, all) => all.indexOf(item) === index)
		.slice(0, max);

/** One plan from the answer, as the form's values. */
export function planValues(part: AiPlanPart, today: string): PlanFormValues {
	const time = (value: string) => (isValidTime(value) ? value : '');
	const title = String(part.title ?? '')
		.trim()
		.slice(0, PLAN_TITLE_MAX);
	return {
		title,
		notes: String(part.notes ?? '')
			.trim()
			.slice(0, PLAN_NOTES_MAX),
		location: String(part.location ?? '')
			.trim()
			.slice(0, PLAN_LOCATION_MAX),
		date: isValidDateISO(part.date) ? part.date : today,
		allDay: Boolean(part.allDay),
		startTime: part.allDay ? '' : time(part.startTime) || DEFAULT_START,
		endTime: part.allDay ? '' : time(part.endTime),
		vibe: suggestVibe(title)?.vibe ?? '',
		link: '',
		surprise: false,
		revealWhen: 'start',
		hint: '',
		place: ''
	};
}

/** The whole answer, tidied: the main plan, the rest, and the extras. */
export function fromAnswer(
	answer: AiPlan | null,
	today: string
): Omit<PlanRead, 'photo' | 'source'> | null {
	if (!answer?.isPlan) return null;
	const parts = (answer.plans ?? []).filter((part) => String(part?.title ?? '').trim());
	if (!parts.length) return null;
	const [first, ...rest] = parts
		.slice(0, 1 + MORE_PLANS_MAX)
		.map((part) => planValues(part, today));
	const replyBy = isValidDateISO(answer.replyBy) && answer.replyBy >= today ? answer.replyBy : '';
	return {
		values: first,
		more: rest,
		lookup: String(answer.lookUp ?? '')
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, 160),
		extras: {
			replyBy,
			notes: tidyList(answer.inviteNotes, 3),
			bring: tidyList(answer.bring, 8),
			isTicket: Boolean(answer.isTicket)
		}
	};
}

export async function readPlan(
	text: string,
	today: string,
	screenshot: ContentBlock | null = null
): Promise<PlanRead | null> {
	// A link on its own: the event's page, read for its event details and picture.
	const link = screenshot ? null : linkIn(text);
	let pageContent = '';
	let photoLink: URL | null = null;
	if (link) {
		const page = await fetchPage(link);
		if ('problem' in page) return null;
		const data = findEventData(page.html);
		const facts = eventLines(data);
		pageContent = `${facts ? `EVENT DETAILS:\n${facts}\n\n` : ''}PAGE TEXT:\n${pageText(page.html).slice(0, 12_000)}`;
		photoLink = photoLinkIn(page.html, data, link);
	}

	const [answer, photo] = await Promise.all([
		askForJson<AiPlan>({
			...(screenshot ? { model: 'sharp' as const } : {}),
			system: `You turn a quick note into a plan on a shared household calendar. Australian English.
Today is ${todayForPrompt(today)}.
- isPlan: false if it isn't something happening on a day.
- title: short, sentence case, e.g. "Dinner with Sam". Leave the day, time and place out of it.
- date: YYYY-MM-DD. A weekday means the next one from today; "tonight" is today.
- allDay: true for things without a time, like a birthday or a trip.
- startTime and endTime: 24-hour HH:MM, or "" if not said. "7" for dinner means 19:00.
- location: the place if given, else "".
- notes: anything else worth keeping, else "".${READING}${screenshot ? SCREENSHOT : ''}${link ? PAGE : ''}`,
			content: screenshot
				? [screenshot, textBlock(text || 'Make a plan from this screenshot.')]
				: link
					? pageContent
					: text,
			schema: SCHEMA,
			maxTokens: 1200,
			timeoutMs: screenshot || link ? 40_000 : 15_000
		}),
		photoLink ? fetchPhoto(photoLink) : null
	]);
	const read = fromAnswer(answer, today);
	if (!read) return null;
	if (link) read.values.link = link.href;
	return { ...read, photo, source: screenshot ? 'screenshot' : link ? 'link' : 'text' };
}
