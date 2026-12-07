// Checks the calendar event reader and writer (src/lib/features/calendar/ical-event.ts) against
// real events, without them leaving the Mac. First save some with the calendar check:
//
//   node tools/caldav-spike.mjs --save-samples      (into .calendar-samples/, git-ignored)
//   node tools/calendar-roundtrip.ts                (Node 22.18 or later runs TypeScript as is)
//
// For every saved event it checks that: an unchanged plan gives back the file byte for byte; a
// new title changes the title and nothing else (alerts, map pins, Apple's own fields kept); a
// moved time reads back exactly; and a fresh file made from the plan reads back the same. It
// prints only check names, field names and counts, never what an event says.
//
// HOME_TIME_ZONE sets the home's zone (Australia/Sydney if not).
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import ICAL from 'ical.js';
import {
	readEvent,
	writeEvent,
	type EventFields
} from '../src/lib/features/calendar/ical-event.ts';

const FOLDER = '.calendar-samples';
const ZONE = process.env.HOME_TIME_ZONE ?? 'Australia/Sydney';
const NOW = new Date();

if (!existsSync(FOLDER)) {
	console.error(`No ${FOLDER} folder: run node tools/caldav-spike.mjs --save-samples first.`);
	process.exit(1);
}

const problems = new Map<string, number>();
const note = (check: string, detail: string) => {
	const key = `${check}: ${detail}`;
	problems.set(key, (problems.get(key) ?? 0) + 1);
};

/** The master event's properties as name → value strings, and its parts (alerts) as text. */
function shape(file: string) {
	const root = new ICAL.Component(ICAL.parse(file));
	const events = root.getAllSubcomponents('vevent');
	const master = events.find((event) => !event.hasProperty('recurrence-id')) ?? events[0];
	const properties = new Map<string, string[]>();
	for (const property of master.getAllProperties()) {
		const list = properties.get(property.name) ?? [];
		list.push(property.toICALString());
		properties.set(property.name, list);
	}
	return {
		properties,
		parts: master.getAllSubcomponents().map((part) => part.toString()),
		others: events.filter((event) => event !== master).map((event) => event.toString()),
		zones: root.getAllSubcomponents('vtimezone').map((zone) => zone.toString())
	};
}

/** Property names whose values differ between two shapes, apart from the ones expected to. */
function differences(a: ReturnType<typeof shape>, b: ReturnType<typeof shape>, allowed: string[]) {
	const names = new Set([...a.properties.keys(), ...b.properties.keys()]);
	const changed: string[] = [];
	for (const name of names) {
		if (allowed.includes(name)) continue;
		if (JSON.stringify(a.properties.get(name)) !== JSON.stringify(b.properties.get(name)))
			changed.push(name.toUpperCase());
	}
	if (JSON.stringify(a.parts) !== JSON.stringify(b.parts)) changed.push('(alerts and other parts)');
	if (JSON.stringify(a.others) !== JSON.stringify(b.others)) changed.push('(changed occurrences)');
	if (JSON.stringify(a.zones) !== JSON.stringify(b.zones)) changed.push('(time zones)');
	return changed;
}

const fieldsOf = (read: NonNullable<ReturnType<typeof readEvent>>): EventFields => ({
	uid: read.uid,
	title: read.title,
	notes: read.notes,
	location: read.location,
	startsAt: read.startsAt,
	endsAt: read.endsAt,
	allDay: read.allDay,
	url: read.url
});

const sameFields = (a: EventFields, b: EventFields, check: string) => {
	for (const key of [
		'title',
		'notes',
		'location',
		'startsAt',
		'endsAt',
		'allDay',
		'url'
	] as const) {
		const left = a[key] ?? null;
		const right = b[key] ?? null;
		const same =
			left === right ||
			((key === 'startsAt' || key === 'endsAt') &&
				left &&
				right &&
				Date.parse(left as string) === Date.parse(right as string));
		if (!same) note(check, key);
	}
};

let files = 0;
let events = 0;
let repeating = 0;
for (const calendar of readdirSync(FOLDER)) {
	for (const name of readdirSync(join(FOLDER, calendar)).filter((file) => file.endsWith('.ics'))) {
		files += 1;
		const original = readFileSync(join(FOLDER, calendar, name), 'utf8');
		const read = readEvent(original, { timeZone: ZONE });
		if (!read) {
			note('read', 'no event could be read');
			continue;
		}
		events += 1;
		if (read.repeats) repeating += 1;
		const fields = fieldsOf(read);

		// 1. Unchanged: the same bytes.
		if (writeEvent(fields, { timeZone: ZONE, original, now: NOW }) !== original)
			note('unchanged plan', 'file differs');

		// 2. A new title: the title changes, and nothing else does.
		const titled = writeEvent(
			{ ...fields, title: `${fields.title} (edited)` },
			{ timeZone: ZONE, original, now: NOW }
		);
		for (const name of differences(shape(original), shape(titled), [
			'summary',
			'last-modified',
			'dtstamp'
		]))
			note('new title', `${name} changed too`);
		const afterTitle = readEvent(titled, { timeZone: ZONE });
		if (!afterTitle) note('new title', 'unreadable after');
		else
			sameFields(
				{ ...fields, title: `${fields.title} (edited)` },
				fieldsOf(afterTitle),
				'new title'
			);

		// 3. Moved a week later (series are edited in Calendar for now, so not those).
		if (!read.repeats) {
			const week = 7 * 86_400_000;
			const moved = {
				...fields,
				startsAt: new Date(Date.parse(fields.startsAt) + week).toISOString(),
				endsAt: fields.endsAt ? new Date(Date.parse(fields.endsAt) + week).toISOString() : null
			};
			const file = writeEvent(moved, { timeZone: ZONE, original, now: NOW });
			const back = readEvent(file, { timeZone: ZONE });
			if (!back) note('moved time', 'unreadable after');
			else sameFields(moved, fieldsOf(back), 'moved time');
			for (const name of differences(shape(original), shape(file), [
				'dtstart',
				'dtend',
				'duration',
				'last-modified',
				'dtstamp',
				'sequence',
				'x-home-base-no-end'
			])) {
				if (name !== '(time zones)') note('moved time', `${name} changed too`);
			}

			// 4. A fresh file from the plan alone reads back the same.
			const fresh = readEvent(writeEvent(fields, { timeZone: ZONE, now: NOW }), { timeZone: ZONE });
			if (!fresh) note('fresh file', 'unreadable');
			else sameFields(fields, fieldsOf(fresh), 'fresh file');
		}
	}
}

console.log(
	`${files} saved files, ${events} events read (${repeating} repeating), home time zone ${ZONE}\n`
);
if (!problems.size) {
	console.log(
		'✓ Every check passed: unchanged plans give back the same bytes, a new title changes only the title, moved times read back exactly, and fresh files read back the same.'
	);
} else {
	for (const [problem, count] of problems) console.log(`✗ ${problem} (${count})`);
	process.exitCode = 1;
}
