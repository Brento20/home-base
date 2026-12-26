import { error } from '@sveltejs/kit';
import { PLANS_PAGE } from './coming.js';

export { PLANS_PAGE, pickComingUp, plansYoureIn } from './coming.js';
import { dbError } from '#lib/server/db.js';
import { background } from '#lib/server/background.js';
import { keptNote } from '#lib/features/calendar/calendar-note.js';
import { sendPlanChanges } from '#lib/features/calendar/calendar.server.js';
import { getHouseholdId, myId } from '#lib/features/household/household.server.js';
import {
	sampleFeedPosts,
	sampleGuestHomes,
	sampleImportedUids,
	samplePlanPhotos,
	samplePlans,
	sampleResponses,
	sampleSurprises
} from '#lib/server/sample-data.js';
import { fetchPage } from '#lib/features/recipes/recipe-page.js';
import { pageTitle, revealAtFor, tidyLink } from './plan-extras.js';

export { pageTitle, revealAtFor, tidyLink };
import { isVibe, type Vibe } from './vibes.js';
import { tidyPlace } from './place.js';
import { forgetPlanPhoto } from './plan-photos.server.js';
import type { ImportedPlan } from './calendar-import.server.js';
import {
	addDays,
	isValidDateISO,
	isValidTime,
	todayISO,
	zonedParts,
	zonedToInstant
} from '#lib/time.js';
import type { FieldErrors, Plan, PlanResponse } from '#lib/types.js';

import {
	PLAN_LINK_MAX,
	PLAN_LOCATION_MAX,
	PLAN_NOTES_MAX,
	PLAN_TITLE_MAX,
	REVEAL_WHEN,
	SURPRISE_HINT_MAX,
	type PlanField,
	type PlanFormValues,
	type PlanInput,
	type RevealWhen
} from './plan-input.js';

/**
 * Plans: the dated events on Today and the Plans tab. Times are stored as instants and shown
 * in the household's time zone; all-day plans start at local midnight.
 *
 * Plans another home invited yours to show up here too (plan-invites.server.ts). The lists
 * don't filter by home: row-level security returns exactly this home's plans and the ones it's
 * invited to.
 */

export type { PlanField, PlanFormValues, PlanInput };

interface PlanRow {
	id: string;
	household_id: string;
	title: string;
	notes: string;
	location: string;
	starts_at: string;
	ends_at: string | null;
	all_day: boolean;
	post_id: string | null;
	calendar_id?: string | null;
	private_to?: string | null;
	calendar_occurrence?: string | null;
	calendar_kept?: string | null;
	calendar_kept_at?: string | null;
	calendar_sources?: { name: string; colour: string | null; home_base: boolean } | null;
	plan_invites: {
		household_id: string;
		guest_home: string;
		host_home: string;
		invited_by_name: string;
	}[];
	plan_responses: { profile_id: string; response: PlanResponse }[];
	vibe?: string | null;
	link_url?: string | null;
	link_title?: string | null;
	photo_path?: string | null;
	surprise_by?: string | null;
	reveal_at?: string | null;
	revealed_at?: string | null;
	unwrapped_by?: string[] | null;
	place?: unknown;
	ticket_path?: string | null;
}

/** A surprise's real details, which only its planner can read (public.plan_surprises). */
interface SecretRow {
	plan_id: string;
	title: string;
	location: string;
	notes: string;
	vibe: string | null;
	link_url: string | null;
	link_title: string | null;
	photo_path: string | null;
	place?: unknown;
	ticket_path?: string | null;
}

type Secrets = Map<string, SecretRow>;

const COLUMNS = `id, household_id, title, notes, location, starts_at, ends_at, all_day, post_id,
	vibe, link_url, link_title, photo_path, surprise_by, reveal_at, revealed_at, unwrapped_by,
	place, ticket_path,
	calendar_id, calendar_occurrence, calendar_kept, calendar_kept_at, private_to,
	calendar_sources ( name, colour, home_base ),
	plan_invites ( household_id, guest_home, host_home, invited_by_name ),
	plan_responses ( profile_id, response )`;

/**
 * A saved change goes to the plan's calendar (the one it came from, or the home base calendar),
 * behind the response: the database queued it, and this sends it. The sync job sends anything
 * that couldn't go now.
 */
function sendToCalendar(locals: App.Locals) {
	const sending = sendPlanChanges(locals);
	if (sending) background('calendar push', sending);
}

/** Who you are and which home, to tell your plans from ones you're invited to. */
async function viewer(locals: App.Locals) {
	return { home: await getHouseholdId(locals), me: myId(locals) };
}

/** The surprises you're planning, by plan: their real details (row-level security: yours only). */
async function readSecrets(locals: App.Locals): Promise<Secrets> {
	const { supabase } = locals;
	if (!supabase) return new Map();
	const { data, error: readError } = await supabase.from('plan_surprises').select('*');
	// Before the migration's pushed, there are no surprises.
	if (readError) return new Map();
	return new Map(((data ?? []) as SecretRow[]).map((row) => [row.plan_id, row]));
}

const photoAddress = (planId: string, path: string | null | undefined) =>
	path ? `/plans/${planId}/photo?v=${path.split('/')[1]?.split('.')[0] ?? ''}` : null;

const ticketAddress = (planId: string, path: string | null | undefined) =>
	path ? `/plans/${planId}/ticket?v=${path.split('/')[1]?.split('.')[0] ?? ''}` : null;

const linkFrom = (url: string | null | undefined, title: string | null | undefined) =>
	url ? { url, title: title || null } : null;

/** Surprises whose time has come, still waiting: revealed behind the response. */
function revealDue(locals: App.Locals, rows: PlanRow[]) {
	const now = Date.now();
	const due = rows.filter(
		(row) =>
			row.surprise_by &&
			!row.revealed_at &&
			row.reveal_at &&
			new Date(row.reveal_at).getTime() <= now
	);
	const { supabase } = locals;
	if (!supabase || !due.length) return;
	background(
		'reveal surprises',
		Promise.all(due.map((row) => supabase.rpc('reveal_plan', { target: row.id }))).then(() =>
			sendToCalendar(locals)
		)
	);
}

function toPlan(
	row: PlanRow,
	{ home, me }: { home: string; me: string },
	secrets: Secrets = new Map()
): Plan {
	const secret = secrets.get(row.id);
	const hidden = Boolean(row.surprise_by && !row.revealed_at);
	const plan: Plan = {
		id: row.id,
		title: secret?.title ?? row.title,
		notes: secret ? secret.notes : row.notes,
		location: secret ? secret.location : row.location,
		startsAt: new Date(row.starts_at).toISOString(),
		endsAt: row.ends_at ? new Date(row.ends_at).toISOString() : null,
		allDay: row.all_day,
		postId: row.post_id,
		vibe: isVibe(secret ? secret.vibe : row.vibe)
			? ((secret ? secret.vibe : row.vibe) as Vibe)
			: null,
		link: secret
			? linkFrom(secret.link_url, secret.link_title)
			: linkFrom(row.link_url, row.link_title),
		photoUrl: photoAddress(row.id, secret ? secret.photo_path : row.photo_path),
		place: tidyPlace(secret ? secret.place : row.place),
		ticketUrl: ticketAddress(row.id, secret ? secret.ticket_path : row.ticket_path)
	};
	if (row.surprise_by) {
		const mine = row.surprise_by === me;
		plan.surprise = {
			by: row.surprise_by,
			mine,
			hidden,
			revealAt: row.reveal_at ? new Date(row.reveal_at).toISOString() : null,
			// While it's hidden, the row's notes are the hint.
			hint: hidden ? row.notes : '',
			unwrapped: mine || (row.unwrapped_by ?? []).includes(me)
		};
	}
	if (row.calendar_id) {
		// In someone's calendar (src/lib/features/calendar): a change here goes there too.
		plan.calendar = {
			name: row.calendar_sources?.name || 'Calendar',
			colour: row.calendar_sources?.colour ?? null,
			onlyYou: Boolean(row.private_to),
			repeats: Boolean(row.calendar_occurrence),
			homeBase: Boolean(row.calendar_sources?.home_base),
			// Only your own home's: guests didn't make the change that lost.
			replaced: row.household_id === home ? keptNote(row.calendar_kept, row.calendar_kept_at) : null
		};
	}
	const invites = row.plan_invites ?? [];
	if (row.household_id !== home) {
		// Another home's plan: the only invite row you can see is your own home's.
		const yours = invites.find((invite) => invite.household_id === home);
		plan.invitedBy = { name: yours?.invited_by_name ?? 'Someone', home: yours?.host_home ?? '' };
	} else if (invites.length) {
		plan.guestHomes = invites.map((invite) => ({
			id: invite.household_id,
			name: invite.guest_home
		}));
	}
	if (plan.invitedBy || plan.guestHomes)
		plan.myResponse =
			(row.plan_responses ?? []).find((entry) => entry.profile_id === me)?.response ?? null;
	return plan;
}

/** Sample mode: your answer, and which homes were invited, from the sample's own lists. */
function withSampleGuests(plan: Plan, me: string): Plan {
	const decorated = withSampleSurprise(
		{
			...plan,
			photoUrl: samplePlanPhotos.get(plan.id) ?? plan.photoUrl ?? null,
			ticketUrl: samplePlanPhotos.get(`${plan.id}:ticket`) ?? plan.ticketUrl ?? null
		},
		me
	);
	const homes = sampleGuestHomes[plan.id];
	if (!homes && !plan.invitedBy) return decorated;
	return {
		...decorated,
		...(plan.invitedBy ? {} : { guestHomes: (homes ?? []).map((name) => ({ id: name, name })) }),
		myResponse: sampleResponses.get(`${plan.id}:${me}`) ?? null
	};
}

/** Sample mode's surprises, as the database would show them to `me`. */
function withSampleSurprise(plan: Plan, me: string): Plan {
	const surprise = sampleSurprises.get(plan.id);
	if (!surprise) return plan;
	const hidden = !surprise.revealedAt;
	const mine = surprise.by === me;
	const secret = hidden && mine ? surprise.secret : null;
	return {
		...plan,
		...(secret
			? {
					title: secret.title,
					location: secret.location,
					notes: secret.notes,
					vibe: secret.vibe,
					link: secret.link,
					place: secret.place ?? null
				}
			: {}),
		surprise: {
			by: surprise.by,
			mine,
			hidden,
			revealAt: surprise.revealAt,
			hint: hidden ? plan.notes : '',
			unwrapped: mine || surprise.unwrappedBy.includes(me)
		}
	};
}

function revealSample(id: string) {
	const surprise = sampleSurprises.get(id);
	const plan = samplePlans.find((entry) => entry.id === id);
	if (!surprise || !plan || surprise.revealedAt) return;
	if (surprise.secret) Object.assign(plan, surprise.secret);
	surprise.secret = null;
	surprise.revealedAt = new Date().toISOString();
	surprise.unwrappedBy = [surprise.by];
}

/** A plan as editable form values, in household time. */
export function planToFormValues(plan: Plan): PlanFormValues {
	const start = zonedParts(new Date(plan.startsAt));
	const surprise = plan.surprise?.mine && plan.surprise.hidden ? plan.surprise : null;
	return {
		title: plan.title,
		notes: plan.notes,
		location: plan.location,
		date: start.date,
		allDay: plan.allDay,
		startTime: plan.allDay ? '' : start.time,
		endTime: plan.endsAt && !plan.allDay ? zonedParts(new Date(plan.endsAt)).time : '',
		vibe: plan.vibe ?? '',
		link: plan.link?.url ?? '',
		surprise: Boolean(surprise),
		revealWhen: surprise ? revealWhenOf(plan, surprise.revealAt) : 'start',
		hint: surprise?.hint ?? '',
		place: plan.place ? JSON.stringify(plan.place) : ''
	};
}

/** Which choice a saved reveal time matches, for the edit form ("When it starts" if none). */
function revealWhenOf(plan: Plan, revealAt: string | null): RevealWhen {
	if (!revealAt) return 'start';
	const start = zonedParts(new Date(plan.startsAt));
	return (
		REVEAL_WHEN.find(
			(when) =>
				revealAtFor(start.date, plan.allDay ? '00:00' : start.time, plan.allDay, when) ===
				new Date(revealAt).toISOString()
		) ?? 'start'
	);
}

/** The found place the form sends back (JSON), tidied; null for none. */
function placeFromForm(text: string) {
	if (!text) return null;
	try {
		return tidyPlace(JSON.parse(text));
	} catch {
		return null;
	}
}

export function parsePlanForm(form: FormData) {
	const values: PlanFormValues = {
		title: String(form.get('title') ?? '').trim(),
		notes: String(form.get('notes') ?? '').trim(),
		location: String(form.get('location') ?? '').trim(),
		date: String(form.get('date') ?? ''),
		allDay: form.get('allDay') === 'on',
		startTime: String(form.get('startTime') ?? ''),
		endTime: String(form.get('endTime') ?? ''),
		vibe: isVibe(form.get('vibe')) ? String(form.get('vibe')) : '',
		link: String(form.get('link') ?? '').trim(),
		surprise: form.get('surprise') === 'on',
		revealWhen: (REVEAL_WHEN as readonly string[]).includes(String(form.get('revealWhen')))
			? (String(form.get('revealWhen')) as RevealWhen)
			: 'start',
		hint: String(form.get('hint') ?? '').trim(),
		place: String(form.get('place') ?? '')
	};
	const errors: FieldErrors<PlanField> = {};
	const linkUrl = tidyLink(values.link);
	if (values.link && !linkUrl) errors.link = 'That link doesn’t look right.';
	else if (values.link.length > PLAN_LINK_MAX) errors.link = 'That link is too long.';
	if (values.hint.length > SURPRISE_HINT_MAX)
		errors.hint = `Keep the hint under ${SURPRISE_HINT_MAX} characters.`;

	if (!values.title) errors.title = 'Give the plan a name.';
	else if (values.title.length > PLAN_TITLE_MAX)
		errors.title = `Keep it under ${PLAN_TITLE_MAX} characters.`;
	if (values.notes.length > PLAN_NOTES_MAX) errors.notes = 'Notes are too long.';
	if (values.location.length > PLAN_LOCATION_MAX) errors.location = 'That location is too long.';

	if (!values.date) errors.date = 'Pick a date.';
	else if (!isValidDateISO(values.date)) errors.date = 'That date doesn’t look right.';

	if (!values.allDay) {
		if (!values.startTime) errors.startTime = 'Add a start time, or make it all day.';
		else if (!isValidTime(values.startTime)) errors.startTime = 'That time doesn’t look right.';
		if (values.endTime && !isValidTime(values.endTime))
			errors.endTime = 'That time doesn’t look right.';
		else if (values.endTime && values.endTime === values.startTime)
			errors.endTime = 'End after it starts.';
	}

	const valid = Object.keys(errors).length === 0;
	const input: PlanInput | null = valid
		? {
				title: values.title,
				notes: values.notes,
				location: values.location,
				allDay: values.allDay,
				startsAt: zonedToInstant(
					values.date,
					values.allDay ? '00:00' : values.startTime
				).toISOString(),
				// An end time earlier than the start means it finishes after midnight.
				endsAt:
					!values.allDay && values.endTime
						? zonedToInstant(
								values.endTime < values.startTime ? addDays(values.date, 1) : values.date,
								values.endTime
							).toISOString()
						: null,
				vibe: isVibe(values.vibe) ? values.vibe : null,
				linkUrl,
				place: form.has('place') ? placeFromForm(values.place) : undefined,
				surprise: values.surprise
					? {
							revealAt: revealAtFor(
								values.date,
								values.startTime,
								values.allDay,
								values.revealWhen
							),
							hint: values.hint
						}
					: null
			}
		: null;

	return { input, errors, values, valid };
}

/**
 * How many plans the Plans list draws at first: about two screens. More load as you scroll near
 * the end. A long list is slow to slide in and out of however little data it is (the browser
 * draws and photographs the whole page for the transition), so the list grows only as needed.
 */
export const PLANS_PAGE_MAX = 100;

/**
 * A page of the Plans list: `limit` plans from the start of today, after skipping `offset`,
 * and whether there are later ones still.
 */
export async function listUpcomingPlansPage(
	locals: App.Locals,
	offset = 0,
	limit = PLANS_PAGE
): Promise<{ plans: Plan[]; hasMore: boolean }> {
	const plans = await listUpcomingPlans(locals, limit + 1, offset);
	return { plans: plans.slice(0, limit), hasMore: plans.length > limit };
}

/** Everything from the start of today, soonest first. */
export async function listUpcomingPlans(
	locals: App.Locals,
	limit = 100,
	offset = 0
): Promise<Plan[]> {
	const startOfToday = zonedToInstant(todayISO()).toISOString();
	const { supabase } = locals;
	if (!supabase) {
		return samplePlans
			.filter((plan) => plan.startsAt >= startOfToday)
			.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
			.slice(offset, offset + limit)
			.map((plan) => withSampleGuests(plan, myId(locals)));
	}

	// No home filter: row-level security gives this home's plans and the ones it's invited to.
	// Your surprises' real details come in the same breath (a handful of rows, yours only).
	const [you, { data, error: readError }, secrets] = await Promise.all([
		viewer(locals),
		supabase
			.from('plans')
			.select(COLUMNS)
			.gte('starts_at', startOfToday)
			.order('starts_at')
			.order('id') // a steady order for plans at the same time, so pages never overlap
			.range(offset, offset + limit - 1),
		readSecrets(locals)
	]);

	if (readError) dbError(readError);
	const rows = (data ?? []) as unknown as PlanRow[];
	revealDue(locals, rows);
	return rows.map((row) => toPlan(row, you, secrets));
}

/**
 * Plans on any day from `fromISO` up to (not including) `untilISO`, household-local dates:
 * for the month view. A plan that started earlier but is still going counts too.
 */
export async function listPlansBetween(
	locals: App.Locals,
	fromISO: string,
	untilISO: string
): Promise<Plan[]> {
	const from = zonedToInstant(fromISO).toISOString();
	const until = zonedToInstant(untilISO).toISOString();
	const { supabase } = locals;
	if (!supabase) {
		return samplePlans
			.filter((plan) => plan.startsAt < until && (plan.endsAt ?? plan.startsAt) >= from)
			.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
			.map((plan) => withSampleGuests(plan, myId(locals)));
	}

	// No home filter: row-level security gives this home's plans and the ones it's invited to.
	const [you, { data, error: readError }, secrets] = await Promise.all([
		viewer(locals),
		supabase
			.from('plans')
			.select(COLUMNS)
			.lt('starts_at', until)
			.or(`starts_at.gte.${from},ends_at.gte.${from}`)
			.order('starts_at')
			.limit(500),
		readSecrets(locals)
	]);

	if (readError) dbError(readError);
	const rows = (data ?? []) as unknown as PlanRow[];
	revealDue(locals, rows);
	return rows.map((row) => toPlan(row, you, secrets));
}

export async function getPlan(locals: App.Locals, id: string): Promise<Plan> {
	const { supabase } = locals;
	if (!supabase) {
		const plan = samplePlans.find((entry) => entry.id === id);
		if (!plan) error(404, 'That plan doesn’t exist any more.');
		return withSampleGuests(plan, myId(locals));
	}

	const [you, { data, error: readError }, secrets] = await Promise.all([
		viewer(locals),
		supabase.from('plans').select(COLUMNS).eq('id', id).maybeSingle(),
		readSecrets(locals)
	]);
	if (readError) dbError(readError);
	if (!data) error(404, 'That plan doesn’t exist any more.');
	return toPlan(data as unknown as PlanRow, you, secrets);
}

const toRow = (input: PlanInput) => ({
	title: input.title,
	notes: input.notes,
	location: input.location,
	starts_at: input.startsAt,
	ends_at: input.endsAt,
	all_day: input.allDay
});

/** The form's extras, for a plan row or a surprise's real details. */
const extrasOf = (input: PlanInput) => ({
	vibe: input.vibe ?? null,
	link_url: input.linkUrl ?? null,
	...(input.place !== undefined ? { place: input.place } : {})
});

/** What everyone but the planner sees of a surprise: the time, and the hint as its notes. */
const maskedRow = (input: PlanInput, hint: string) => ({
	...toRow(input),
	title: 'Surprise',
	location: '',
	notes: hint,
	vibe: null,
	link_url: null,
	link_title: null,
	place: null
});

const secretOf = (input: PlanInput) => ({
	title: input.title,
	location: input.location,
	notes: input.notes,
	...extrasOf(input)
});

/**
 * Saves a new plan and returns its id. `postId` links it to the feed post it was made from, so
 * the post shows the plan and the plan links back to the conversation.
 */
export async function createPlan(
	locals: App.Locals,
	input: PlanInput,
	postId: string | null = null
): Promise<string> {
	const { supabase } = locals;
	const surprise = input.surprise ?? null;
	if (!supabase) {
		const id = crypto.randomUUID();
		const { surprise: _surprise, linkUrl, ...plain } = input;
		void _surprise;
		const link = linkUrl ? { url: linkUrl, title: null } : null;
		if (surprise) {
			samplePlans.push({
				id,
				...plain,
				title: 'Surprise',
				location: '',
				notes: surprise.hint,
				vibe: null,
				link: null,
				place: null,
				postId
			});
			sampleSurprises.set(id, {
				by: myId(locals),
				revealAt: surprise.revealAt,
				revealedAt: null,
				unwrappedBy: [],
				secret: {
					title: input.title,
					location: input.location,
					notes: input.notes,
					vibe: input.vibe ?? null,
					link,
					place: input.place ?? null
				}
			});
		} else samplePlans.push({ id, ...plain, link, postId });
		const post = postId ? sampleFeedPosts.find((entry) => entry.id === postId) : null;
		post?.plans.push({
			id,
			title: surprise ? 'Surprise' : input.title,
			startsAt: input.startsAt,
			allDay: input.allDay
		});
		return id;
	}

	const householdId = await getHouseholdId(locals);
	const { data, error: insertError } = await supabase
		.from('plans')
		.insert({
			household_id: householdId,
			post_id: postId,
			...(surprise
				? {
						...maskedRow(input, surprise.hint),
						surprise_by: myId(locals),
						reveal_at: surprise.revealAt
					}
				: { ...toRow(input), ...extrasOf(input) })
		})
		.select('id')
		.single();
	if (insertError) dbError(insertError);
	if (surprise) {
		const { error: secretError } = await supabase
			.from('plan_surprises')
			.insert({ plan_id: data.id, ...secretOf(input) });
		if (secretError) {
			// No half a surprise: without its details it's just a plan called Surprise.
			await supabase.from('plans').delete().eq('id', data.id);
			dbError(secretError);
		}
	}
	sendToCalendar(locals);
	if (input.linkUrl) findLinkTitle(locals, data.id, input.linkUrl, Boolean(surprise));
	return data.id;
}

/**
 * Saves an edit. A surprise you're planning keeps its secret: the details go to its private
 * row, and the plan everyone sees changes only its time and hint. Switching the surprise off
 * reveals it.
 */
export async function updatePlan(
	locals: App.Locals,
	id: string,
	input: PlanInput,
	before: Plan | null = null
) {
	const wasHidden = Boolean(before?.surprise?.mine && before.surprise.hidden);
	const surprise = wasHidden ? (input.surprise ?? null) : null;
	if (wasHidden && !surprise) await revealPlan(locals, id);
	const { supabase } = locals;
	if (!supabase) {
		const plan = samplePlans.find((entry) => entry.id === id);
		if (!plan) error(404, 'That plan doesn’t exist any more.');
		if (plan.calendar) plan.calendar.replaced = null;
		const { surprise: _surprise, linkUrl, ...plain } = input;
		void _surprise;
		const link = linkUrl
			? { url: linkUrl, title: linkUrl === plan.link?.url ? (plan.link?.title ?? null) : null }
			: null;
		const hiddenOne = surprise ? sampleSurprises.get(id) : null;
		if (hiddenOne && surprise) {
			Object.assign(plan, {
				startsAt: input.startsAt,
				endsAt: input.endsAt,
				allDay: input.allDay,
				notes: surprise.hint
			});
			hiddenOne.revealAt = surprise.revealAt;
			hiddenOne.secret = {
				title: input.title,
				location: input.location,
				notes: input.notes,
				vibe: input.vibe ?? null,
				link,
				place: input.place === undefined ? (hiddenOne.secret?.place ?? null) : input.place
			};
		} else Object.assign(plan, plain, { link });
		for (const post of sampleFeedPosts) {
			const entry = post.plans.find((each) => each.id === id);
			if (entry)
				Object.assign(entry, {
					title: surprise ? 'Surprise' : input.title,
					startsAt: input.startsAt,
					allDay: input.allDay
				});
		}
		return;
	}

	const linkChanged = (input.linkUrl ?? null) !== (before?.link?.url ?? null);
	const { data, error: updateError } = await supabase
		.from('plans')
		.update(
			surprise
				? { ...maskedRow(input, surprise.hint), reveal_at: surprise.revealAt }
				: {
						...toRow(input),
						...extrasOf(input),
						...(linkChanged ? { link_title: null } : {})
					}
		)
		.eq('id', id)
		.select('id');
	if (updateError) dbError(updateError);
	if (!data?.length) error(404, 'That plan doesn’t exist any more.');
	if (surprise) {
		const { error: secretError } = await supabase.from('plan_surprises').upsert({
			plan_id: id,
			...secretOf(input),
			...(linkChanged ? { link_title: null } : {})
		});
		if (secretError) dbError(secretError);
	}
	sendToCalendar(locals);
	if (input.linkUrl && linkChanged) findLinkTitle(locals, id, input.linkUrl, Boolean(surprise));
}

/** Reveals a surprise: its planner, any time; anyone in the home once its time has come. */
export async function revealPlan(locals: App.Locals, id: string) {
	const { supabase } = locals;
	if (!supabase) {
		const surprise = sampleSurprises.get(id);
		if (!surprise) return false;
		const due = surprise.revealAt && surprise.revealAt <= new Date().toISOString();
		if (surprise.by !== myId(locals) && !due) return false;
		revealSample(id);
		return true;
	}
	const { data, error: revealError } = await supabase.rpc('reveal_plan', { target: id });
	if (revealError) dbError(revealError);
	if (data) sendToCalendar(locals);
	return Boolean(data);
}

/** Unwrap it: the moment a surprise is shown to someone it was for (revealed first if due). */
export async function unwrapPlan(locals: App.Locals, id: string) {
	const { supabase } = locals;
	if (!supabase) {
		if (!(await revealPlan(locals, id))) return false;
		const surprise = sampleSurprises.get(id);
		const me = myId(locals);
		if (surprise && !surprise.unwrappedBy.includes(me)) surprise.unwrappedBy.push(me);
		return true;
	}
	const { data, error: unwrapError } = await supabase.rpc('unwrap_plan', { target: id });
	if (unwrapError) dbError(unwrapError);
	if (data) sendToCalendar(locals);
	return Boolean(data);
}

/**
 * The linked page's title ("Booking for 2 at 7pm"), found behind the response and saved on the
 * plan (or the surprise's details), so the link reads as more than an address. Best effort.
 */
function findLinkTitle(locals: App.Locals, planId: string, url: string, secret: boolean) {
	const { supabase } = locals;
	if (!supabase) return;
	background(
		'plan link title',
		(async () => {
			const page = await fetchPage(new URL(url));
			if ('problem' in page) return;
			const title = pageTitle(page.html);
			if (!title) return;
			await (secret
				? supabase
						.from('plan_surprises')
						.update({ link_title: title })
						.eq('plan_id', planId)
						.eq('link_url', url)
				: supabase
						.from('plans')
						.update({ link_title: title })
						.eq('id', planId)
						.eq('link_url', url));
		})()
	);
}

export async function deletePlan(locals: App.Locals, id: string) {
	const { supabase } = locals;
	if (!supabase) {
		const index = samplePlans.findIndex((entry) => entry.id === id);
		if (index >= 0) samplePlans.splice(index, 1);
		sampleSurprises.delete(id);
		await forgetPlanPhoto(locals, id);
		for (const post of sampleFeedPosts) post.plans = post.plans.filter((entry) => entry.id !== id);
		return;
	}

	// The photo file first: the database can't delete stored files.
	await forgetPlanPhoto(locals, id);
	const { error: deleteError } = await supabase.from('plans').delete().eq('id', id);
	if (deleteError) dbError(deleteError);
	sendToCalendar(locals);
}

/** Saves imported plans, skipping any already copied from the same calendar event. */
export async function importPlans(locals: App.Locals, plans: ImportedPlan[]) {
	const { supabase } = locals;
	if (!supabase) {
		let added = 0;
		for (const { sourceUid, title, notes, location, startsAt, endsAt, allDay } of plans) {
			if (sampleImportedUids.has(sourceUid)) continue;
			sampleImportedUids.add(sourceUid);
			samplePlans.push({
				id: crypto.randomUUID(),
				title,
				notes,
				location,
				startsAt,
				endsAt,
				allDay
			});
			added += 1;
		}
		return { added, alreadyHere: plans.length - added };
	}

	if (plans.length === 0) return { added: 0, alreadyHere: 0 };
	const householdId = await getHouseholdId(locals);
	const { data, error: insertError } = await supabase
		.from('plans')
		.upsert(
			plans.map((plan) => ({
				household_id: householdId,
				source_uid: plan.sourceUid,
				...toRow(plan)
			})),
			{ onConflict: 'household_id,source_uid', ignoreDuplicates: true }
		)
		.select('id');
	if (insertError) dbError(insertError);
	const added = data?.length ?? 0;
	if (added) sendToCalendar(locals);
	return { added, alreadyHere: plans.length - added };
}
