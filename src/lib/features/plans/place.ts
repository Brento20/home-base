/**
 * A plan's place, as found online when it was added (place-lookup.server.ts): its name and
 * address, and when there are, a phone number, website, menu and opening hours, with the site
 * they came from (shown with them: found online, worth a check). Stored on the plan as JSON, so
 * everything that reads it goes through `tidyPlace` first and never trusts its shape.
 *
 * Maps links are Google Maps's own (no key needed); the phone becomes a tel: link.
 */
import { isPublicUrl } from '#lib/features/recipes/recipe-page.js';

/** One day's opening: day 0 is Sunday; times are "HH:MM", a close before the open runs past midnight. */
export interface OpeningHours {
	day: number;
	opens: string;
	closes: string;
}

/** A spot on the map. */
export interface MapPoint {
	latitude: number;
	longitude: number;
}

export interface Place {
	name: string;
	address: string;
	phone: string | null;
	website: string | null;
	menu: string | null;
	/** Every opening, Sunday to Saturday; empty when the hours weren't found. */
	hours: OpeningHours[];
	/** The site the details came from ("theoysterroom.com.au"), shown with them. */
	source: string | null;
	/** Where it is on the map (map-pin.server.ts), when that was found. */
	point?: MapPoint | null;
}

const text = (value: unknown, max: number) =>
	typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';

function link(value: unknown): string | null {
	const typed = text(value, 500);
	if (!typed) return null;
	try {
		const url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
		return isPublicUrl(url) && url.hostname.includes('.') ? url.href : null;
	} catch {
		return null;
	}
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A phone number as dialled: digits, spaces, a leading +, brackets and dashes only. */
function phone(value: unknown): string | null {
	const typed = text(value, 30);
	if (!typed || !/^\+?[\d\s()-]{6,}$/.test(typed)) return null;
	return (typed.match(/\d/g)?.length ?? 0) >= 6 ? typed : null;
}

/** A spot from anywhere, or null if it isn't one on Earth (0, 0 is a failed search, not a venue). */
export function pointFrom(value: unknown): MapPoint | null {
	const { latitude, longitude } = (value ?? {}) as Partial<MapPoint>;
	if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
	if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)) return null;
	return latitude === 0 && longitude === 0 ? null : { latitude, longitude };
}

/** A place from anywhere (the lookup's answer, the form, the database), tidied; null if it isn't one. */
export function tidyPlace(value: unknown): Place | null {
	if (!value || typeof value !== 'object') return null;
	const raw = value as Record<string, unknown>;
	const name = text(raw.name, 120);
	if (!name) return null;
	const hours = Array.isArray(raw.hours)
		? raw.hours
				.map((entry) => {
					const item = (entry ?? {}) as Record<string, unknown>;
					const day = Number(item.day);
					const opens = text(item.opens, 5);
					const closes = text(item.closes, 5);
					return Number.isInteger(day) &&
						day >= 0 &&
						day <= 6 &&
						TIME.test(opens) &&
						TIME.test(closes)
						? { day, opens, closes }
						: null;
				})
				.filter((entry): entry is OpeningHours => entry !== null)
				.slice(0, 21)
		: [];
	const point = pointFrom(raw.point);
	const source = text(raw.source, 120)
		.replace(/^https?:\/\//, '')
		.replace(/^www\./, '')
		.split('/')[0];
	return {
		name,
		address: text(raw.address, 200),
		phone: phone(raw.phone),
		website: link(raw.website),
		menu: link(raw.menu),
		hours,
		source: source && source.includes('.') ? source : null,
		...(point ? { point } : {})
	};
}

/** Google Maps, searching for the place (or a location as typed). */
export function mapsUrl(
	place: Pick<Place, 'name' | 'address'> | null,
	location = ''
): string | null {
	const query = place ? [place.name, place.address].filter(Boolean).join(', ') : location.trim();
	if (!query) return null;
	return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Google Maps directions to the place, from wherever the phone is. */
export function directionsUrl(
	place: Pick<Place, 'name' | 'address'> | null,
	location = ''
): string | null {
	const query = place ? [place.name, place.address].filter(Boolean).join(', ') : location.trim();
	if (!query) return null;
	return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
}

export const telUrl = (number: string) => `tel:${number.replace(/[^\d+]/g, '')}`;

const DAY_NAMES = [
	'Sundays',
	'Mondays',
	'Tuesdays',
	'Wednesdays',
	'Thursdays',
	'Fridays',
	'Saturdays'
];

/** "5:30 pm", "11 am", "midnight". */
export function clockName(time: string): string {
	const [hour, minute] = time.split(':').map(Number);
	if (hour === 0 && minute === 0) return 'midnight';
	if (hour === 12 && minute === 0) return 'midday';
	const shown = hour % 12 || 12;
	return `${shown}${minute ? `:${String(minute).padStart(2, '0')}` : ''} ${hour < 12 ? 'am' : 'pm'}`;
}

/** Its hours on a weekday: "Open 5:30 to 11 pm on Saturdays", "Closed on Mondays", or null if unknown. */
export function hoursOn(place: Place, weekday: number): string | null {
	if (!place.hours.length) return null;
	const day = place.hours.filter((entry) => entry.day === weekday);
	if (!day.length) return `Closed on ${DAY_NAMES[weekday]}`;
	const spans = day.map((entry) => `${clockName(entry.opens)} to ${clockName(entry.closes)}`);
	return `Open ${spans.join(' and ')} on ${DAY_NAMES[weekday]}`;
}

const minutesOf = (time: string) => {
	const [hour, minute] = time.split(':').map(Number);
	return hour * 60 + minute;
};

/**
 * Open right now, at `weekday` and `time` (the home's): { open: true, until: '11 pm' },
 * { open: false, opens: '5:30 pm' } later today, or null when the hours aren't known.
 */
export function openNow(
	place: Place,
	weekday: number,
	time: string
): { open: true; until: string } | { open: false; opens: string | null } | null {
	if (!place.hours.length) return null;
	const now = minutesOf(time);
	const yesterday = (weekday + 6) % 7;
	for (const entry of place.hours) {
		const opens = minutesOf(entry.opens);
		const closes = minutesOf(entry.closes);
		const overnight = closes <= opens;
		if (entry.day === weekday && now >= opens && (overnight || now < closes))
			return { open: true, until: clockName(entry.closes) };
		if (overnight && entry.day === yesterday && now < closes)
			return { open: true, until: clockName(entry.closes) };
	}
	const later = place.hours
		.filter((entry) => entry.day === weekday && minutesOf(entry.opens) > now)
		.sort((a, b) => minutesOf(a.opens) - minutesOf(b.opens))[0];
	return { open: false, opens: later ? clockName(later.opens) : null };
}

/** What a place search is kept under: its words, lower case, so "The Oyster Room" finds it again. */
export const placeKey = (query: string) =>
	query
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim()
		.slice(0, 200);

/** A few minutes spare, so "Leave by" means arriving on time, parked. */
export const SPARE_MINUTES = 5;

/** When to leave: the drive and a few spare minutes before it starts, to the five minutes before. */
export function leaveBy(startsAt: Date, minutes: number): Date {
	const leave = startsAt.getTime() - (minutes + SPARE_MINUTES) * 60_000;
	const five = 5 * 60_000;
	return new Date(Math.floor(leave / five) * five);
}

/** How long a plan with no end time is taken to last, for spotting a clash. */
export const ASSUMED_HOURS = 2;

/**
 * The first plan that overlaps a time (instants, ms), skipping `exceptId` (the plan being edited)
 * and all-day plans (a birthday doesn't clash with dinner). `endsAt` null means ASSUMED_HOURS.
 */
export function firstClash<
	T extends { id: string; startsAt: string; endsAt: string | null; allDay: boolean }
>(
	plans: readonly T[],
	start: number,
	end: number | null,
	exceptId: string | null = null
): T | null {
	const until = end && end > start ? end : start + ASSUMED_HOURS * 3_600_000;
	for (const plan of plans) {
		if (plan.id === exceptId || plan.allDay) continue;
		const from = Date.parse(plan.startsAt);
		const to = plan.endsAt ? Date.parse(plan.endsAt) : from + ASSUMED_HOURS * 3_600_000;
		if (from < until && to > start) return plan;
	}
	return null;
}

/**
 * Whether what's in Where still means the place: a word of its name (four letters or more, so
 * not "the" or "bar") is still there. Typing somewhere else lets the found place go.
 */
export function stillMeans(where: string, place: Pick<Place, 'name'>): boolean {
	const typed = ` ${placeKey(where)} `;
	const words = placeKey(place.name)
		.split(' ')
		.filter((word) => word.length >= 4);
	return words.length ? words.some((word) => typed.includes(` ${word}`)) : typed.trim().length > 0;
}

/** What a found place brings, for its card: "Phone, menu and hours". */
export function placeFacts(place: Place): string {
	const facts = [
		place.phone && 'phone',
		place.menu && 'menu',
		place.website && !place.menu && 'website',
		place.hours.length && 'hours'
	].filter((fact): fact is string => Boolean(fact));
	if (!facts.length) return '';
	const listed =
		facts.length === 1 ? facts[0] : `${facts.slice(0, -1).join(', ')} and ${facts.at(-1)}`;
	return listed[0].toUpperCase() + listed.slice(1);
}
