import ICAL from 'ical.js';

/**
 * One calendar event as home base and Apple Calendar both see it (step 2 of the calendar plan).
 *
 * - `writeEvent` turns a plan into a calendar file Apple reads exactly: the home's time zone with
 *   its own VTIMEZONE, all-day dates with the end as the day after, and a plan with no end shown
 *   as an hour without home base then thinking it has one.
 * - Given the event's `original` file, it changes only the fields home base owns and only when
 *   they differ, so alerts, map pins and Apple's own fields survive, and an unchanged plan
 *   gives back the original byte for byte.
 * - `readEvent` reads a file back into those fields.
 *
 * It never writes ORGANIZER or ATTENDEE (iCloud could email them), and it never registers time
 * zones with ical.js: that registry is global, and in a Worker one file's zones would leak into
 * the next. Zoned times are worked out from the zone's name with Intl instead.
 *
 * Self-contained (it imports only ical.js), so tools/calendar-roundtrip.ts can run it with plain
 * Node against real events without them leaving the Mac.
 */

/** A place's spot on the map. */
export interface MapPin {
	address: string;
	latitude: number;
	longitude: number;
}

export interface EventFields {
	uid: string;
	title: string;
	notes: string;
	location: string;
	/** An instant (ISO). All-day: midnight at the start of its first day, in the home's zone. */
	startsAt: string;
	/** An instant, or null: no end for a timed plan, a single day for an all-day one. */
	endsAt: string | null;
	allDay: boolean;
	/** Its spot on the map, for Apple's pin. An event's own pin for the same place is kept. */
	pin?: MapPin | null;
	/** The event's link. Left as it is when undefined. */
	url?: string | null;
}

export interface ReadEvent extends EventFields {
	url: string | null;
	/** It repeats: a day is changed here (writeDay), its series in Calendar for now. */
	repeats: boolean;
	cancelled: boolean;
	sequence: number;
	/** It carries Apple's map pin. */
	pinned: boolean;
	/** When it was last changed (LAST-MODIFIED, else DTSTAMP), as an instant, or null. */
	lastModified: string | null;
}

/** When a plan's alert goes off, in minutes from its start: before is negative. */
export interface AlertOffsets {
	timed: number;
	/** From the midnight an all-day plan starts at. */
	allDay: number;
}

interface Options {
	/** The home's time zone (an IANA name, like Australia/Sydney). */
	timeZone: string;
	/** The event's file as last read from the calendar, when there is one. */
	original?: string;
	/** The default alert, for a new event. An existing event keeps the alerts it has. */
	alert?: AlertOffsets | null;
	now?: Date;
}

/** Marks a plan with no end: written as an hour, read back as no end while it still is one. */
const NO_END = 'X-HOME-BASE-NO-END';
const NO_END_MINUTES = 60;
const PRODID = '-//home base//home base//EN';

// ---------------------------------------------------------------- time zones, by name

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
const nameFormatters = new Map<string, Intl.DateTimeFormat>();

/** Wall-clock parts of an instant in a zone. */
function wallClock(instant: number, zone: string) {
	let format = partsFormatters.get(zone);
	if (!format) {
		format = new Intl.DateTimeFormat('en-AU', {
			timeZone: zone,
			hourCycle: 'h23',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit'
		});
		partsFormatters.set(zone, format);
	}
	const parts: Record<string, number> = {};
	for (const part of format.formatToParts(new Date(instant))) {
		if (part.type !== 'literal') parts[part.type] = Number(part.value);
	}
	return {
		year: parts.year,
		month: parts.month,
		day: parts.day,
		hour: parts.hour,
		minute: parts.minute,
		second: parts.second
	};
}

/** The zone's offset from UTC at an instant, in minutes. */
function offsetAt(instant: number, zone: string) {
	const local = wallClock(instant, zone);
	const asUtc = Date.UTC(
		local.year,
		local.month - 1,
		local.day,
		local.hour,
		local.minute,
		local.second
	);
	return Math.round((asUtc - Math.floor(instant / 1000) * 1000) / 60_000);
}

/** The instant a wall-clock time in a zone names (the earlier one, in the hour that repeats). */
function instantOf(
	year: number,
	month: number,
	day: number,
	hour: number,
	minute: number,
	second: number,
	zone: string
) {
	const wall = Date.UTC(year, month - 1, day, hour, minute, second);
	let instant = wall - offsetAt(wall, zone) * 60_000;
	instant = wall - offsetAt(instant, zone) * 60_000;
	// In the hour the clocks go back, prefer the first of the two.
	const earlier = instant - 3_600_000;
	if (wall - offsetAt(earlier, zone) * 60_000 === earlier) return earlier;
	return instant;
}

/** The instant a date (YYYY-MM-DD) and a clock time (HH:MM) name in a zone. */
export function instantIn(zone: string, date: string, time: string) {
	const [year, month, day] = date.split('-').map(Number);
	const [hour, minute] = time.split(':').map(Number);
	return instantOf(year, month, day, hour, minute, 0, zone);
}

/** Whether Intl knows a zone, remembered: building a formatter to find out is slow. */
const knownZones = new Map<string, boolean>();
const knownZone = (zone: string) => {
	let known = knownZones.get(zone);
	if (known === undefined) {
		try {
			new Intl.DateTimeFormat('en-AU', { timeZone: zone });
			known = true;
		} catch {
			known = false;
		}
		knownZones.set(zone, known);
	}
	return known;
};

/** The zone's short name at an instant (AEDT), or its offset when it has none. */
function zoneName(instant: number, zone: string) {
	let format = nameFormatters.get(zone);
	if (!format) {
		format = new Intl.DateTimeFormat('en-AU', { timeZone: zone, timeZoneName: 'short' });
		nameFormatters.set(zone, format);
	}
	return format.formatToParts(new Date(instant)).find((part) => part.type === 'timeZoneName')
		?.value;
}

const utcOffset = (minutes: number) => ICAL.UtcOffset.fromSeconds(minutes * 60);

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/**
 * A VTIMEZONE for a zone across some years: every clock change as its own observance, worked
 * out from Intl, so it's right for any zone without a time zone database of our own.
 */
export function vtimezone(zone: string, fromYear: number, toYear: number) {
	const key = `${zone} ${fromYear} ${toYear}`;
	const known = zoneCache.get(key);
	if (known) return new ICAL.Component(known.toJSON());
	const component = new ICAL.Component('vtimezone');
	component.addPropertyWithValue('tzid', zone);
	const start = Date.UTC(fromYear, 0, 1);
	const end = Date.UTC(toYear + 1, 0, 1);

	const observance = (at: number, from: number, to: number, kind: 'standard' | 'daylight') => {
		const part = new ICAL.Component(kind);
		// An observance starts at the wall-clock time before the change.
		const local = wallClock(at - 1, zone);
		const clock = new Date(
			Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute) + 60_000
		);
		part.addPropertyWithValue(
			'dtstart',
			ICAL.Time.fromData({
				year: clock.getUTCFullYear(),
				month: clock.getUTCMonth() + 1,
				day: clock.getUTCDate(),
				hour: clock.getUTCHours(),
				minute: clock.getUTCMinutes(),
				second: 0,
				isDate: false
			})
		);
		part.addPropertyWithValue('tzoffsetfrom', utcOffset(from));
		part.addPropertyWithValue('tzoffsetto', utcOffset(to));
		const name = zoneName(at, zone);
		if (name && !/^(GMT|UTC)/.test(name)) part.addPropertyWithValue('tzname', name);
		component.addSubcomponent(part);
	};

	// Where the range starts, then every change, found day by day and then to the minute.
	const first = offsetAt(start, zone);
	const firstPart = new ICAL.Component('standard');
	firstPart.addPropertyWithValue(
		'dtstart',
		ICAL.Time.fromData({
			year: fromYear,
			month: 1,
			day: 1,
			hour: 0,
			minute: 0,
			second: 0,
			isDate: false
		})
	);
	firstPart.addPropertyWithValue('tzoffsetfrom', utcOffset(first));
	firstPart.addPropertyWithValue('tzoffsetto', utcOffset(first));
	const firstName = zoneName(start, zone);
	if (firstName && !/^(GMT|UTC)/.test(firstName))
		firstPart.addPropertyWithValue('tzname', firstName);
	component.addSubcomponent(firstPart);

	// A week at a time (no zone changes its clocks twice in a week), then to the minute: about
	// 160 looks for three years, a few milliseconds of a Worker's budget.
	const WEEK = 7 * 86_400_000;
	let previous = first;
	for (let at = start; at < end; at += WEEK) {
		const next = offsetAt(Math.min(at + WEEK, end), zone);
		if (next === previous) continue;
		let low = at;
		let high = Math.min(at + WEEK, end);
		while (high - low > 60_000) {
			const middle = low + Math.floor((high - low) / 120_000) * 60_000;
			if (offsetAt(middle, zone) === previous) low = middle;
			else high = middle;
		}
		observance(high, previous, next, next > previous ? 'daylight' : 'standard');
		previous = next;
	}
	zoneCache.set(key, component);
	return new ICAL.Component(component.toJSON());
}

const zoneCache = new Map<string, ICAL.Component>();

// ---------------------------------------------------------------- reading

/** A property's time as an instant, whatever its kind: UTC, zoned by name, or floating. */
function instantFrom(property: ICAL.Property | null, homeZone: string): number | null {
	if (!property) return null;
	const time = property.getFirstValue() as ICAL.Time | null;
	if (!time) return null;
	if (time.isDate) return instantOf(time.year, time.month, time.day, 0, 0, 0, homeZone);
	if (time.zone?.tzid === 'UTC' || time.zone === ICAL.Timezone.utcTimezone) {
		return Date.UTC(time.year, time.month - 1, time.day, time.hour, time.minute, time.second);
	}
	const tzid = property.getParameter('tzid');
	const zone = typeof tzid === 'string' && knownZone(tzid) ? tzid : homeZone;
	return instantOf(time.year, time.month, time.day, time.hour, time.minute, time.second, zone);
}

/** The local date (YYYY-MM-DD) of an all-day property. */
function dateOf(property: ICAL.Property) {
	const time = property.getFirstValue() as ICAL.Time;
	return `${time.year}-${pad(time.month)}-${pad(time.day)}`;
}

const addDaysISO = (date: string, days: number) => {
	const [y, m, d] = date.split('-').map(Number);
	const next = new Date(Date.UTC(y, m - 1, d + days));
	return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
};

const midnight = (date: string, zone: string) => {
	const [y, m, d] = date.split('-').map(Number);
	return instantOf(y, m, d, 0, 0, 0, zone);
};

const text = (event: ICAL.Component, name: string) => {
	const value = event.getFirstPropertyValue(name);
	return value == null ? '' : String(value);
};

/** The event a file is about: the series itself, not one of its changed occurrences. */
function masterOf(root: ICAL.Component) {
	const events = root.getAllSubcomponents('vevent');
	return events.find((event) => !event.hasProperty('recurrence-id')) ?? events[0] ?? null;
}

/** When an event was last changed, from its own LAST-MODIFIED (or DTSTAMP), in UTC as written. */
function modifiedAt(event: ICAL.Component) {
	for (const name of ['last-modified', 'dtstamp']) {
		const instant = instantFrom(event.getFirstProperty(name), 'UTC');
		if (instant !== null) return new Date(instant).toISOString();
	}
	return null;
}

function readMaster(event: ICAL.Component, homeZone: string): ReadEvent | null {
	const startProperty = event.getFirstProperty('dtstart');
	const startsAtMs = instantFrom(startProperty, homeZone);
	if (!startProperty || startsAtMs == null) return null;
	const allDay = (startProperty.getFirstValue() as ICAL.Time).isDate;

	let endsAt: string | null = null;
	const endProperty = event.getFirstProperty('dtend');
	const duration = event.getFirstPropertyValue('duration') as ICAL.Duration | null;
	if (allDay) {
		const startDate = dateOf(startProperty);
		let endDate: string | null = null;
		if (endProperty && (endProperty.getFirstValue() as ICAL.Time).isDate)
			endDate = dateOf(endProperty);
		else if (duration)
			endDate = addDaysISO(startDate, Math.max(1, Math.round(duration.toSeconds() / 86_400)));
		// One day ends at the next midnight: no end of its own.
		if (endDate && endDate > addDaysISO(startDate, 1))
			endsAt = new Date(midnight(endDate, homeZone)).toISOString();
	} else {
		let endMs = instantFrom(endProperty, homeZone);
		if (endMs == null && duration) endMs = startsAtMs + duration.toSeconds() * 1000;
		const noEnd =
			String(event.getFirstPropertyValue(NO_END.toLowerCase()) ?? '').toUpperCase() === 'TRUE' &&
			endMs === startsAtMs + NO_END_MINUTES * 60_000;
		if (endMs != null && endMs > startsAtMs && !noEnd) endsAt = new Date(endMs).toISOString();
	}

	return {
		uid: text(event, 'uid'),
		title: text(event, 'summary'),
		notes: text(event, 'description'),
		location: text(event, 'location'),
		// Apple sometimes writes an empty link; that's no link.
		url: text(event, 'url') || null,
		startsAt: new Date(startsAtMs).toISOString(),
		endsAt,
		allDay,
		repeats: event.hasProperty('rrule') || event.hasProperty('rdate'),
		cancelled: text(event, 'status').toUpperCase() === 'CANCELLED',
		sequence: Number(event.getFirstPropertyValue('sequence') ?? 0) || 0,
		pinned: event.hasProperty('x-apple-structured-location'),
		lastModified: modifiedAt(event)
	};
}

/** Reads a calendar file's event into home base's fields. Null if it has no usable event. */
export function readEvent(file: string, { timeZone }: { timeZone: string }): ReadEvent | null {
	let root: ICAL.Component;
	try {
		root = new ICAL.Component(ICAL.parse(file));
	} catch {
		return null;
	}
	const event = root.name === 'vevent' ? root : masterOf(root);
	return event ? readMaster(event, timeZone) : null;
}

/** One occurrence of an event: the event itself, or one day of a repeating series. */
export interface Occurrence extends ReadEvent {
	/** Which occurrence, as its recurrence id in the event's own time ('' when it doesn't repeat). */
	occurrence: string;
}

/** How many occurrences of a series are looked at before giving up on reaching the window. */
const MAX_STEPS = 3000;
const DAY_MS = 86_400_000;

/** A series' time on the wall clock as if it were UTC: cheap, and within a day of the instant. */
const floatingMs = (time: ICAL.Time) =>
	Date.UTC(time.year, time.month - 1, time.day, time.hour, time.minute, time.second);

/**
 * A daily or weekly series that began long ago, started again a little before the window: the
 * same days, without stepping through years of them (a daily series from 2021 is 2,000 steps).
 * Only for series without COUNT (counted from their first day) and with a whole number of days
 * between repeats; the restarted first day lands before the window, so it's never shown. Null
 * when the series is fine as it is.
 */
function restarted(master: ICAL.Component, from: number): ICAL.Component | null {
	const rule = master.getFirstPropertyValue('rrule') as ICAL.Recur | null;
	const start = master.getFirstPropertyValue('dtstart') as ICAL.Time | null;
	if (!rule || !start || rule.count || master.getAllProperties('rrule').length > 1) return null;
	const periodDays =
		rule.freq === 'DAILY'
			? rule.interval || 1
			: rule.freq === 'WEEKLY'
				? 7 * (rule.interval || 1)
				: 0;
	if (!periodDays) return null;
	// Whole periods to skip, leaving at least two before the window.
	const periods = Math.floor((from - floatingMs(start)) / (periodDays * DAY_MS)) - 2;
	if (periods < 4) return null;
	const days = periods * periodDays;
	const copy = new ICAL.Component(master.toJSON());
	for (const name of ['dtstart', 'dtend']) {
		const property = copy.getFirstProperty(name);
		const value = property?.getFirstValue() as ICAL.Time | undefined;
		if (!property || !value) continue;
		const moved = value.clone();
		moved.adjust(days, 0, 0, 0);
		property.setValue(moved);
	}
	return copy;
}

/** A floating time from a series, as an instant: in the zone its start was written in. */
function instantOfTime(time: ICAL.Time, tzid: unknown, homeZone: string) {
	if (time.isDate) return instantOf(time.year, time.month, time.day, 0, 0, 0, homeZone);
	if (time.zone?.tzid === 'UTC' || time.zone === ICAL.Timezone.utcTimezone)
		return Date.UTC(time.year, time.month - 1, time.day, time.hour, time.minute, time.second);
	const zone = typeof tzid === 'string' && knownZone(tzid) ? tzid : homeZone;
	return instantOf(time.year, time.month, time.day, time.hour, time.minute, time.second, zone);
}

/**
 * The event's occurrences that overlap `from`..`until` (instants): the event itself when it
 * doesn't repeat, or each day of a series, with its exceptions (moved or retitled days) and
 * without its skipped or cancelled ones. Empty for a cancelled event or a file that isn't one.
 */
export function readOccurrences(
	file: string,
	{ timeZone, from, until }: { timeZone: string; from: number; until: number }
): Occurrence[] {
	let root: ICAL.Component;
	try {
		root = new ICAL.Component(ICAL.parse(file));
	} catch {
		return [];
	}
	const master = root.name === 'vevent' ? root : masterOf(root);
	const event = master ? readMaster(master, timeZone) : null;
	if (!master || !event || event.cancelled) return [];
	const overlaps = (item: ReadEvent) => {
		const start = Date.parse(item.startsAt);
		const end = item.endsAt
			? Date.parse(item.endsAt)
			: start + (item.allDay ? 86_400_000 : NO_END_MINUTES * 60_000);
		return start < until && end > from;
	};
	if (!event.repeats) return overlaps(event) ? [{ ...event, occurrence: '' }] : [];

	const exceptions = root
		.getAllSubcomponents('vevent')
		.filter((each) => each !== master && each.hasProperty('recurrence-id'));
	const series = new ICAL.Event(restarted(master, from) ?? master, { exceptions });
	const zone = master.getFirstProperty('dtstart')?.getParameter('tzid');
	const length = Date.parse(event.endsAt ?? event.startsAt) - Date.parse(event.startsAt);
	const found: Occurrence[] = [];
	const steps = series.iterator();
	for (let step = 0; step < MAX_STEPS; step++) {
		const next = steps.next();
		if (!next) break;
		// Well before the window (by the wall clock, give or take a zone): next, without the
		// slower work of placing it. An exception moved into the window from a day this far
		// back is the one thing missed.
		const wall = floatingMs(next);
		if (wall + Math.max(0, length) < from - 2 * DAY_MS) continue;
		if (wall > until + 2 * DAY_MS) break;
		const start = instantOfTime(next, zone, timeZone);
		if (start >= until) break;
		const details = series.getOccurrenceDetails(next);
		const occurrence = details.recurrenceId.toString();
		let item: ReadEvent | null;
		if (details.item.component !== series.component) {
			// A day changed on its own: read as it is.
			item = readMaster(details.item.component, timeZone);
			if (!item || item.cancelled) continue;
			item = { ...item, repeats: true };
		} else {
			const startsAt = new Date(start).toISOString();
			let endsAt: string | null = null;
			if (event.endsAt) {
				// Same length on the wall clock, so a daylight saving change doesn't stretch it.
				const wallEnd = details.endDate
					? instantOfTime(
							details.endDate,
							master.getFirstProperty('dtend')?.getParameter('tzid') ?? zone,
							timeZone
						)
					: start + length;
				endsAt = new Date(wallEnd > start ? wallEnd : start + length).toISOString();
			}
			item = { ...event, startsAt, endsAt };
		}
		if (overlaps(item)) found.push({ ...item, occurrence });
	}
	return found;
}

// ---------------------------------------------------------------- writing

const utcTime = (instant: number) => ICAL.Time.fromJSDate(new Date(instant), true);

/** Writes start and end in the home's zone (all-day as dates), replacing whatever was there. */
function setTimes(event: ICAL.Component, fields: EventFields, zone: string) {
	event.removeAllProperties('dtstart');
	event.removeAllProperties('dtend');
	event.removeAllProperties('duration');
	event.removeAllProperties(NO_END.toLowerCase());
	const start = Date.parse(fields.startsAt);

	if (fields.allDay) {
		const local = wallClock(start, zone);
		const startDate = `${local.year}-${pad(local.month)}-${pad(local.day)}`;
		let endDate = addDaysISO(startDate, 1);
		if (fields.endsAt) {
			const end = wallClock(Date.parse(fields.endsAt), zone);
			const lastMidnight = `${end.year}-${pad(end.month)}-${pad(end.day)}`;
			if (lastMidnight > endDate) endDate = lastMidnight;
		}
		const asDate = (date: string) => {
			const [year, month, day] = date.split('-').map(Number);
			return ICAL.Time.fromData({ year, month, day, isDate: true });
		};
		event.addPropertyWithValue('dtstart', asDate(startDate));
		event.addPropertyWithValue('dtend', asDate(endDate));
		return;
	}

	const zoned = (name: string, instant: number) => {
		const local = wallClock(instant, zone);
		const property = new ICAL.Property(name, event);
		property.setParameter('tzid', zone);
		property.setValue(
			ICAL.Time.fromData({
				year: local.year,
				month: local.month,
				day: local.day,
				hour: local.hour,
				minute: local.minute,
				second: local.second,
				isDate: false
			})
		);
		event.addProperty(property);
	};
	const end = fields.endsAt ? Date.parse(fields.endsAt) : null;
	zoned('dtstart', start);
	if (end != null && end > start) {
		zoned('dtend', end);
	} else {
		zoned('dtend', start + NO_END_MINUTES * 60_000);
		event.addPropertyWithValue(NO_END.toLowerCase(), 'TRUE');
	}
}

/** The alert's TRIGGER, from the event's start. */
function trigger(minutes: number) {
	const property = new ICAL.Property('trigger');
	property.setValue(ICAL.Duration.fromSeconds(minutes * 60));
	return property;
}

/** Apple's map pin for the place, titled as the event's location is, so Calendar shows them as one. */
function pinFor(location: string, pin: MapPin) {
	const property = new ICAL.Property('x-apple-structured-location');
	// A parameter can't hold a double quote or a line break.
	const plain = (text: string) => text.replace(/\s+/g, ' ').replaceAll('"', '’').trim();
	property.resetType('uri');
	property.setParameter('x-address', plain(pin.address));
	property.setParameter('x-apple-radius', '100');
	property.setParameter('x-title', plain(location));
	property.setValue(`geo:${pin.latitude},${pin.longitude}`);
	return property;
}

/** A VTIMEZONE for the zone covering these instants' years, as a component. */
function zoneFor(zone: string, instants: number[]) {
	const years = instants.map((instant) => wallClock(instant, zone).year);
	return vtimezone(zone, Math.min(...years), Math.max(...years) + 1);
}

const sameInstant = (a: string | null, b: string | null) =>
	a === b || (a != null && b != null && Date.parse(a) === Date.parse(b));

/**
 * The calendar file for a plan. With `original`, only what differs is changed and everything
 * else is kept; when nothing differs, the original comes back as it was.
 */
export function writeEvent(
	fields: EventFields,
	{ timeZone, original, alert = null, now = new Date() }: Options
): string {
	if (original) {
		const root = new ICAL.Component(ICAL.parse(original));
		const event = root.name === 'vevent' ? root : masterOf(root);
		const current = event ? readMaster(event, timeZone) : null;
		if (event && current)
			return merge(original, root, current, fields, timeZone, alert, now) ?? original;
	}

	const root = new ICAL.Component('vcalendar');
	root.addPropertyWithValue('version', '2.0');
	root.addPropertyWithValue('prodid', PRODID);
	root.addPropertyWithValue('calscale', 'GREGORIAN');
	const event = new ICAL.Component('vevent');
	const stamp = utcTime(now.getTime());
	event.addPropertyWithValue('uid', fields.uid);
	event.addPropertyWithValue('dtstamp', stamp);
	event.addPropertyWithValue('created', stamp);
	event.addPropertyWithValue('last-modified', stamp);
	event.addPropertyWithValue('sequence', 0);
	event.addPropertyWithValue('summary', fields.title);
	setTimes(event, fields, timeZone);
	if (fields.location) event.addPropertyWithValue('location', fields.location);
	if (fields.location && fields.pin) event.addProperty(pinFor(fields.location, fields.pin));
	if (fields.notes) event.addPropertyWithValue('description', fields.notes);
	if (fields.url) event.addPropertyWithValue('url', fields.url);
	event.addPropertyWithValue('transp', fields.allDay ? 'TRANSPARENT' : 'OPAQUE');
	if (alert) {
		const alarm = new ICAL.Component('valarm');
		alarm.addPropertyWithValue('action', 'DISPLAY');
		alarm.addPropertyWithValue('description', 'Reminder');
		alarm.addProperty(trigger(fields.allDay ? alert.allDay : alert.timed));
		event.addSubcomponent(alarm);
	}
	if (!fields.allDay) root.addSubcomponent(zoneFor(timeZone, [Date.parse(fields.startsAt)]));
	root.addSubcomponent(event);
	return root.toString() + '\r\n';
}

/** A property as a line of the file. */
function line(name: string, value: string | number | ICAL.Time) {
	const property = new ICAL.Property(name);
	property.setValue(value);
	return property.toICALString();
}

/**
 * Applies what differs to the original text; null when nothing does. It edits the file's own
 * lines rather than rewriting the file, because ical.js doesn't write every property back the
 * way Apple did (a map pin's parameters, for one): every line it doesn't change stays as it was.
 */
function merge(
	original: string,
	root: ICAL.Component,
	current: ReadEvent,
	fields: EventFields,
	zone: string,
	alert: AlertOffsets | null,
	now: Date,
	occurrence = ''
): string | null {
	// What to set (as unfolded lines) or remove (null), by property name.
	const changes = new Map<string, string[] | null>();
	let rescheduled = false;

	if (fields.title !== current.title) changes.set('SUMMARY', [line('summary', fields.title)]);
	if (fields.notes !== current.notes)
		changes.set('DESCRIPTION', fields.notes ? [line('description', fields.notes)] : null);
	if (fields.location !== current.location) {
		changes.set('LOCATION', fields.location ? [line('location', fields.location)] : null);
		// The map pin was for the old place: the new one's, or none.
		changes.set(
			'X-APPLE-STRUCTURED-LOCATION',
			fields.location && fields.pin ? [pinFor(fields.location, fields.pin).toICALString()] : null
		);
	} else if (fields.location && fields.pin && !current.pinned) {
		// Found on the map since the event was written.
		changes.set('X-APPLE-STRUCTURED-LOCATION', [
			pinFor(fields.location, fields.pin).toICALString()
		]);
	}
	if (fields.url !== undefined && (fields.url || null) !== current.url)
		changes.set('URL', fields.url ? [line('url', fields.url)] : null);
	if (
		fields.allDay !== current.allDay ||
		!sameInstant(fields.startsAt, current.startsAt) ||
		!sameInstant(fields.endsAt, current.endsAt)
	) {
		const scratch = new ICAL.Component('vevent');
		setTimes(scratch, fields, zone);
		const of = (name: string) =>
			scratch.getAllProperties(name).map((property) => property.toICALString());
		changes.set('DTSTART', of('dtstart'));
		changes.set('DTEND', of('dtend'));
		changes.set('DURATION', null);
		changes.set(NO_END, of(NO_END.toLowerCase()).length ? of(NO_END.toLowerCase()) : null);
		rescheduled = true;
	}
	if (!changes.size) return null;

	const stamp = utcTime(now.getTime());
	changes.set('LAST-MODIFIED', [line('last-modified', stamp)]);
	changes.set('DTSTAMP', [line('dtstamp', stamp)]);
	if (rescheduled) changes.set('SEQUENCE', [line('sequence', current.sequence + 1)]);

	const needsZone =
		rescheduled &&
		!fields.allDay &&
		!root
			.getAllSubcomponents('vtimezone')
			.some((component) => component.getFirstPropertyValue('tzid') === zone);
	// The default alert follows a plan that becomes all-day (or stops being): left alone, "30
	// minutes before" would go off at 11:30 the night before.
	const moved =
		alert && fields.allDay !== current.allDay
			? {
					from: (current.allDay ? alert.allDay : alert.timed) * 60,
					to: trigger(fields.allDay ? alert.allDay : alert.timed).toICALString()
				}
			: null;
	return patch(
		original,
		changes,
		needsZone ? zoneFor(zone, [Date.parse(fields.startsAt)]) : null,
		moved,
		occurrence
	);
}

/** The file's lines, each with its folded original text and its unfolded content. */
function linesOf(text: string, eol: string) {
	const physical = text.split(eol);
	const ending = physical.at(-1) === '' ? physical.pop() : undefined;
	const lines: { raw: string[]; content: string }[] = [];
	for (const part of physical) {
		const last = lines.at(-1);
		if (last && (part.startsWith(' ') || part.startsWith('\t'))) {
			last.raw.push(part);
			last.content += part.slice(1);
		} else {
			lines.push({ raw: [part], content: part });
		}
	}
	return { lines, ending: ending !== undefined };
}

/** Whether a line is an alert's TRIGGER this many seconds from the event's start. */
function triggersAt(content: string, seconds: number) {
	const value = /^TRIGGER(?:;VALUE=DURATION)?:(.+)$/i.exec(content)?.[1];
	return (
		value !== undefined &&
		ICAL.Duration.isValueString(value) &&
		ICAL.Duration.fromString(value).toSeconds() === seconds
	);
}

const nameOf = (content: string) => content.split(/[;:]/, 1)[0].toUpperCase();

/** An event in a file's lines: where it begins and ends, and the lines that are its own. */
interface Block {
	begin: number;
	end: number;
	own: number[];
}

/** The file's events, in order: a series has one for itself and one for each day changed alone. */
function eventBlocks(lines: { content: string }[]): Block[] {
	const blocks: Block[] = [];
	for (let index = 0; index < lines.length; index++) {
		if (lines[index].content.toUpperCase() !== 'BEGIN:VEVENT') continue;
		const own: number[] = [];
		let depth = 0;
		let end = index + 1;
		for (; end < lines.length; end++) {
			const content = lines[end].content.toUpperCase();
			if (content.startsWith('BEGIN:')) depth += 1;
			else if (content.startsWith('END:')) {
				if (depth === 0) break;
				depth -= 1;
			} else if (depth === 0) own.push(end);
		}
		blocks.push({ begin: index, end, own });
		index = end;
	}
	return blocks;
}

/** A line's value, after its name and parameters (dates and times only: no colons in them). */
const stampIn = (content: string) => content.slice(content.lastIndexOf(':') + 1).trim();

/** An occurrence ("2026-12-12T19:00:00") as calendar files spell it ("20261212T190000"). */
const stampOf = (occurrence: string) => occurrence.replace(/[-:]/g, '');

/** Which day of the series an event is for, or null for the series itself. */
function dayOf(lines: { content: string }[], block: Block) {
	const at = block.own.find((index) => nameOf(lines[index].content) === 'RECURRENCE-ID');
	return at === undefined ? null : stampIn(lines[at].content);
}

/**
 * Sets or removes an event's properties in the text, leaving every other line as it was: the
 * event itself (or the series), or with `occurrence` the one day changed on its own.
 */
function patch(
	original: string,
	changes: Map<string, string[] | null>,
	zone: ICAL.Component | null,
	alert: { from: number; to: string } | null,
	occurrence = ''
) {
	const eol = original.includes('\r\n') ? '\r\n' : '\n';
	const { lines, ending } = linesOf(original, eol);
	const fold = (content: string) => ICAL.helpers.foldline(content).split('\r\n');

	const blocks = eventBlocks(lines);
	const event = occurrence
		? blocks.find((block) => dayOf(lines, block) === stampOf(occurrence))
		: (blocks.find((block) => dayOf(lines, block) === null) ?? blocks[0]);
	if (!event) return original;

	// Where new lines go: before the event's first part (an alert), or before its END.
	const firstPart = lines.findIndex(
		(line, index) => index > event.begin && index < event.end && /^BEGIN:/i.test(line.content)
	);
	const insertAt = firstPart >= 0 ? firstPart : event.end;
	const replaced = new Map<number, string[]>();
	const removed = new Set<number>();
	const added: string[] = [];
	for (const [name, values] of changes) {
		const at = event.own.filter((index) => nameOf(lines[index].content) === name);
		at.forEach((index) => removed.add(index));
		if (!values) continue;
		const folded = values.flatMap(fold);
		if (at.length) replaced.set(at[0], folded);
		else added.push(...folded);
	}

	const out: string[] = [];
	lines.forEach((line, index) => {
		if (zone && index === blocks[0].begin) out.push(...zone.toString().split('\r\n'));
		if (index === insertAt) out.push(...added);
		if (replaced.has(index)) out.push(...replaced.get(index)!);
		else if (
			alert &&
			index > event.begin &&
			index < event.end &&
			triggersAt(line.content, alert.from)
		)
			out.push(alert.to);
		else if (!removed.has(index)) out.push(...line.raw);
	});
	if (insertAt >= lines.length) out.push(...added);
	return out.join(eol) + (ending ? eol : '');
}

// ---------------------------------------------------------------- one day of a series

/** The event for one day of a series that was changed on its own, if there is one. */
const exceptionFor = (root: ICAL.Component, occurrence: string) =>
	root
		.getAllSubcomponents('vevent')
		.find((event) => event.getFirstPropertyValue('recurrence-id')?.toString() === occurrence);

/** One day of a repeating event as it stands, or null when the series has no such day (any more). */
export function readDay(
	file: string,
	occurrence: string,
	{ timeZone }: { timeZone: string }
): ReadEvent | null {
	let root: ICAL.Component;
	try {
		root = new ICAL.Component(ICAL.parse(file));
	} catch {
		return null;
	}
	const exception = exceptionFor(root, occurrence);
	if (exception) {
		const day = readMaster(exception, timeZone);
		return day && !day.cancelled ? { ...day, repeats: true } : null;
	}
	// The zone is within a day of the wall clock, whichever it is.
	const wall = Date.parse(`${occurrence.slice(0, 10)}T00:00:00Z`);
	return (
		readOccurrences(file, { timeZone, from: wall - 2 * DAY_MS, until: wall + 3 * DAY_MS }).find(
			(day) => day.occurrence === occurrence
		) ?? null
	);
}

const stampMs = (stamp: string) =>
	Date.UTC(
		Number(stamp.slice(0, 4)),
		Number(stamp.slice(4, 6)) - 1,
		Number(stamp.slice(6, 8)),
		Number(stamp.slice(9, 11) || 0),
		Number(stamp.slice(11, 13) || 0),
		Number(stamp.slice(13, 15) || 0)
	);

/** What a series has that one day of it doesn't. */
const SERIES_ONLY = new Set(['RRULE', 'RDATE', 'EXDATE', 'EXRULE']);

/** The file with a day of its series given an event of its own, the same as the series so far. */
function withException(original: string, occurrence: string) {
	const eol = original.includes('\r\n') ? '\r\n' : '\n';
	const { lines, ending } = linesOf(original, eol);
	const series = eventBlocks(lines).find((block) => dayOf(lines, block) === null);
	const startLine = series?.own.find((index) => nameOf(lines[index].content) === 'DTSTART');
	if (!series || startLine === undefined) return original;
	const day = stampOf(occurrence);
	const start = lines[startLine].content;
	const moved = stampMs(day) - stampMs(stampIn(start));

	const copy: string[] = [];
	for (let index = series.begin; index <= series.end; index++) {
		const { raw, content } = lines[index];
		const name = series.own.includes(index) ? nameOf(content) : '';
		if (SERIES_ONLY.has(name)) continue;
		if (name === 'DTSTART') {
			copy.push(start.slice(0, start.lastIndexOf(':') + 1) + day);
			// The day it stands in for, written the way the series' start is.
			copy.push(`RECURRENCE-ID${start.slice('DTSTART'.length, start.lastIndexOf(':') + 1)}${day}`);
		} else if (name === 'DTEND') {
			const end = stampIn(content);
			// Same length on the wall clock, spelled as the series' end is (a date, or UTC's Z).
			const at = new Date(stampMs(end) + moved).toISOString().slice(0, 19);
			const stamp = stampOf(at).slice(0, end.replace('Z', '').length);
			copy.push(
				content.slice(0, content.lastIndexOf(':') + 1) + stamp + (end.endsWith('Z') ? 'Z' : '')
			);
		} else copy.push(...raw);
	}
	const out = lines.flatMap((line, index) =>
		index === series.end ? [...line.raw, ...copy] : line.raw
	);
	return out.join(eol) + (ending ? eol : '');
}

/**
 * The file with one day of its series changed and the rest of the series left alone. The original
 * comes back as it was when nothing differs, or the series has no such day.
 */
export function writeDay(
	original: string,
	occurrence: string,
	fields: EventFields,
	{ timeZone, now = new Date() }: { timeZone: string; now?: Date }
): string {
	const root = new ICAL.Component(ICAL.parse(original));
	const current = readDay(original, occurrence, { timeZone });
	if (!current) return original;
	const base = exceptionFor(root, occurrence) ? original : withException(original, occurrence);
	return merge(base, root, current, fields, timeZone, null, now, occurrence) ?? original;
}

/** The file with one day taken out of its series, for good. */
export function removeDay(
	original: string,
	occurrence: string,
	{ timeZone, now = new Date() }: { timeZone: string; now?: Date }
): string {
	const current = readDay(original, occurrence, { timeZone });
	const series = readEvent(original, { timeZone });
	if (!current || !series) return original;
	const stamp = utcTime(now.getTime());
	const text = patch(
		original,
		new Map([
			['LAST-MODIFIED', [line('last-modified', stamp)]],
			['DTSTAMP', [line('dtstamp', stamp)]],
			['SEQUENCE', [line('sequence', series.sequence + 1)]]
		]),
		null,
		null
	);

	const eol = text.includes('\r\n') ? '\r\n' : '\n';
	const { lines, ending } = linesOf(text, eol);
	const blocks = eventBlocks(lines);
	const day = stampOf(occurrence);
	const changed = blocks.find((block) => dayOf(lines, block) === day);
	const master = blocks.find((block) => dayOf(lines, block) === null);
	const startLine = master?.own.find((index) => nameOf(lines[index].content) === 'DTSTART');
	if (startLine === undefined) return original;
	const start = lines[startLine].content;
	const skipped = `EXDATE${start.slice('DTSTART'.length, start.lastIndexOf(':') + 1)}${day}`;
	const out = lines.flatMap((each, index) => {
		if (changed && index >= changed.begin && index <= changed.end) return [];
		return index === startLine ? [...each.raw, skipped] : each.raw;
	});
	return out.join(eol) + (ending ? eol : '');
}
