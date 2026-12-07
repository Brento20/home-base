// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- a Node tool, and the app's type settings have no Node types
// @ts-nocheck
//
// Step 1 of the calendar plan: proves home base can talk to iCloud Calendar before anything is
// built. Run it on the Mac with your own Apple Account. Reading is always safe; with --write it
// also adds, edits and deletes two test events, only ever in a calendar named "home base test"
// (make that calendar in the Calendar app first: a Worker can't create calendars).
//
//   node tools/caldav-spike.mjs           (reads only)
//   node tools/caldav-spike.mjs --write   (and the write tests)
//   node tools/caldav-spike.mjs --save-samples   (also keeps the events it reads in
//                                                  .calendar-samples/ on this Mac, git-ignored,
//                                                  for tools/calendar-roundtrip.ts)
//
// It asks for your Apple Account email and the app-specific password (the password doesn't show
// as you paste it). APPLE_ID and APPLE_APP_PASSWORD in the environment skip the questions.
//
// The app-specific password comes from account.apple.com › Sign-In and Security ›
// App-Specific Passwords. Revoke it there when you're done if you like.
//
// It writes caldav-spike-report.json: calendar names, counts, field names and timings, never an
// event's title, notes, place or people, so the report is safe to send back.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface as createAsker } from 'node:readline/promises';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import ICAL from 'ical.js';

const BASE = process.env.CALDAV_URL ?? 'https://caldav.icloud.com/';
const TEST_CALENDAR = process.env.TEST_CALENDAR ?? 'home base test';
const WRITE = process.argv.includes('--write');
// Keeps each calendar's events from the read window on this Mac, for tools/calendar-roundtrip.ts.
const SAVE_SAMPLES = process.argv.includes('--save-samples');
const SAMPLES = '.calendar-samples';
const PAUSE = WRITE && process.stdin.isTTY && !process.argv.includes('--no-pause');
const REPORT_FILE = 'caldav-spike-report.json';

const NS = {
	d: 'DAV:',
	c: 'urn:ietf:params:xml:ns:caldav',
	cs: 'http://calendarserver.org/ns/',
	a: 'http://apple.com/ns/ical/'
};
const XMLNS = Object.entries(NS)
	.map(([prefix, uri]) => `xmlns:${prefix}="${uri}"`)
	.join(' ');

const report = { ranAt: new Date().toISOString(), write: WRITE, steps: [], calendars: [] };
let failures = 0;

function step(name, ok, detail = {}) {
	report.steps.push({ name, ok, ...detail });
	if (!ok) failures += 1;
	const extra = Object.entries(detail)
		.filter(([key]) => !['ms'].includes(key))
		.map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`)
		.join(', ');
	console.log(
		`${ok ? '✓' : '✗'} ${name}${detail.ms != null ? ` (${detail.ms} ms)` : ''}${extra ? `\n    ${extra}` : ''}`
	);
}

// ---------------------------------------------------------------- requests

const auth = () =>
	'Basic ' +
	Buffer.from(`${process.env.APPLE_ID}:${process.env.APPLE_APP_PASSWORD}`).toString('base64');

async function dav(method, url, { depth, body, headers = {} } = {}) {
	const started = performance.now();
	const response = await fetch(url, {
		method,
		headers: {
			Authorization: auth(),
			...(body
				? {
						'Content-Type':
							method === 'PUT' ? 'text/calendar; charset=utf-8' : 'application/xml; charset=utf-8'
					}
				: {}),
			...(depth != null ? { Depth: String(depth) } : {}),
			...headers
		},
		body,
		redirect: 'follow'
	});
	const text = await response.text();
	return {
		status: response.status,
		text,
		url: response.url || url,
		etag: response.headers.get('etag'),
		ms: Math.round(performance.now() - started)
	};
}

const propfind = (url, depth, props) =>
	dav('PROPFIND', url, {
		depth,
		body: `<?xml version="1.0" encoding="utf-8"?><d:propfind ${XMLNS}><d:prop>${props}</d:prop></d:propfind>`
	});

// ---------------------------------------------------------------- a small, forgiving XML reader

const decode = (text) =>
	text
		.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
		.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
		.replace(/&amp;/g, '&');

/** Elements named `name` (any namespace prefix), as their inner XML. */
function elements(xml, name) {
	const found = [];
	const pattern = new RegExp(
		`<(?:[\\w.-]+:)?${name}\\b[^>]*?(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}>)`,
		'g'
	);
	for (const match of xml.matchAll(pattern)) found.push(match[1] ?? '');
	return found;
}
const first = (xml, name) => elements(xml, name)[0];
const textOf = (xml, name) => {
	const inner = first(xml, name);
	if (inner == null) return null;
	// iCloud sends calendar data as CDATA: take it as it is. Stripping tags first would eat it
	// whole (it has no '>' until its end), which is why the first run read every calendar as empty.
	const cdata = [...inner.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)];
	if (cdata.length)
		return cdata
			.map((part) => part[1])
			.join('')
			.trim();
	return decode(inner.replace(/<[^>]+>/g, '')).trim();
};
const has = (xml, name) => first(xml, name) != null;

/** A multistatus body as responses: href, the props that came back 200, and the response's own status. */
function responses(xml) {
	return elements(xml, 'response').map((block) => {
		const ok = elements(block, 'propstat')
			.filter((propstat) => / 200 /.test(textOf(propstat, 'status') ?? ''))
			.map((propstat) => first(propstat, 'prop') ?? '')
			.join('');
		return {
			href: decode(textOf(block, 'href') ?? ''),
			props: ok,
			status: textOf(block, 'status')
		};
	});
}

const resolve = (href, against) => new URL(href, against).toString();
/** Whether two addresses name the same thing on the server (one may spell @ as %40). */
const same = (a, b) =>
	decodeURIComponent(new URL(a).pathname) === decodeURIComponent(new URL(b).pathname);

/** A calendar file as a component, its time zones known, so zoned times read as instants. */
function readFile(text) {
	const calendar = new ICAL.Component(ICAL.parse(text));
	for (const zone of calendar.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(zone);
	return calendar;
}

// ---------------------------------------------------------------- calendar files

const pad = (n) => String(n).padStart(2, '0');
const stamp = (date) =>
	`${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;

const SYDNEY = [
	'BEGIN:VTIMEZONE',
	'TZID:Australia/Sydney',
	'BEGIN:STANDARD',
	'DTSTART:19700405T030000',
	'RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU',
	'TZOFFSETFROM:+1100',
	'TZOFFSETTO:+1000',
	'TZNAME:AEST',
	'END:STANDARD',
	'BEGIN:DAYLIGHT',
	'DTSTART:19701004T020000',
	'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU',
	'TZOFFSETFROM:+1000',
	'TZOFFSETTO:+1100',
	'TZNAME:AEDT',
	'END:DAYLIGHT',
	'END:VTIMEZONE'
];

/** Folds a content line at 75 octets, as calendar files expect. */
function fold(line) {
	const bytes = Buffer.from(line);
	if (bytes.length <= 75) return line;
	const parts = [];
	let at = 0;
	while (at < bytes.length) {
		let end = Math.min(at + (parts.length ? 74 : 75), bytes.length);
		while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end -= 1;
		parts.push(bytes.subarray(at, end).toString());
		at = end;
	}
	return parts.join('\r\n ');
}

const calendarFile = (event) =>
	[
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//home base//calendar spike//EN',
		'CALSCALE:GREGORIAN',
		...SYDNEY,
		'BEGIN:VEVENT',
		...event,
		'END:VEVENT',
		'END:VCALENDAR'
	]
		.map(fold)
		.join('\r\n') + '\r\n';

/** The fields a calendar's events carry, counted; never their values. */
function fieldCensus(files) {
	const census = {
		events: 0,
		repeating: 0,
		allDay: 0,
		withAlerts: 0,
		withAttendees: 0,
		withStructuredLocation: 0,
		timeZones: {},
		fields: {},
		parseMs: 0,
		bytes: 0
	};
	const cpu = process.cpuUsage();
	const started = performance.now();
	for (const file of files) {
		census.bytes += Buffer.byteLength(file);
		let calendar;
		try {
			calendar = readFile(file);
		} catch {
			census.unreadable = (census.unreadable ?? 0) + 1;
			continue;
		}
		for (const event of calendar.getAllSubcomponents('vevent')) {
			census.events += 1;
			if (event.hasProperty('rrule')) census.repeating += 1;
			const start = event.getFirstProperty('dtstart');
			if (start?.type === 'date') census.allDay += 1;
			const zone = start?.getParameter('tzid');
			if (zone) census.timeZones[zone] = (census.timeZones[zone] ?? 0) + 1;
			if (event.getAllSubcomponents('valarm').length) census.withAlerts += 1;
			if (event.hasProperty('attendee')) census.withAttendees += 1;
			if (event.hasProperty('x-apple-structured-location')) census.withStructuredLocation += 1;
			for (const property of event.getAllProperties()) {
				census.fields[property.name.toUpperCase()] =
					(census.fields[property.name.toUpperCase()] ?? 0) + 1;
			}
		}
	}
	census.parseMs = Math.round(performance.now() - started);
	census.parseCpuMs = Math.round(
		(process.cpuUsage(cpu).user + process.cpuUsage(cpu).system) / 1000
	);
	return census;
}

// ---------------------------------------------------------------- the checks

async function discover() {
	const root = await propfind(BASE, 0, '<d:current-user-principal/>');
	const principalHref = textOf(responses(root.text)[0]?.props ?? '', 'current-user-principal');
	if (root.status === 401) {
		step('Sign in', false, {
			status: 401,
			hint: 'Check APPLE_ID and that APPLE_APP_PASSWORD is an app-specific password'
		});
		return null;
	}
	step('Sign in and find your account', Boolean(principalHref), {
		status: root.status,
		ms: root.ms
	});
	if (!principalHref) return null;
	const principal = resolve(principalHref, root.url);

	const home = await propfind(principal, 0, '<c:calendar-home-set/>');
	const homeHref = textOf(responses(home.text)[0]?.props ?? '', 'calendar-home-set');
	step('Find your calendars', Boolean(homeHref), { status: home.status, ms: home.ms });
	return homeHref ? resolve(homeHref, home.url) : null;
}

async function listCalendars(home) {
	const list = await propfind(
		home,
		1,
		'<d:displayname/><d:resourcetype/><d:current-user-privilege-set/><d:sync-token/><cs:getctag/><c:supported-calendar-component-set/><a:calendar-color/><cs:invite/><cs:shared-url/><cs:source/>'
	);
	const calendars = responses(list.text)
		.filter(({ props }) => has(first(props, 'resourcetype') ?? '', 'calendar'))
		.map(({ href, props }) => {
			const components = first(props, 'supported-calendar-component-set') ?? '';
			const privileges = first(props, 'current-user-privilege-set') ?? '';
			const invite = first(props, 'invite');
			return {
				url: resolve(href, list.url),
				name: textOf(props, 'displayname') || '(no name)',
				events: !components || /VEVENT/i.test(components),
				writable: /<(?:[\w-]+:)?(all|write|write-content)\b/.test(privileges),
				shared: has(props, 'shared-url')
					? 'shared with you'
					: invite != null && /<(?:[\w-]+:)?user\b/.test(invite)
						? 'shared by you'
						: 'not shared',
				subscribed: has(props, 'source'),
				colour: textOf(props, 'calendar-color'),
				syncToken: textOf(props, 'sync-token'),
				ctag: textOf(props, 'getctag')
			};
		});
	step('List calendars, shared ones included', calendars.length > 0, {
		status: list.status,
		ms: list.ms,
		count: calendars.length,
		sharedWithYou: calendars.filter((c) => c.shared === 'shared with you').length
	});
	return calendars;
}

async function readCalendar(calendar) {
	const from = new Date(Date.now() - 7 * 864e5);
	const to = new Date(Date.now() + 90 * 864e5);
	const query = await dav('REPORT', calendar.url, {
		depth: 1,
		body: `<?xml version="1.0" encoding="utf-8"?><c:calendar-query ${XMLNS}><d:prop><d:getetag/><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${stamp(from)}" end="${stamp(to)}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`
	});
	const answered = responses(query.text);
	const files = answered.map(({ props }) => textOf(props, 'calendar-data')).filter(Boolean);
	const census = fieldCensus(files);
	if (SAVE_SAMPLES) {
		const folder = `${SAMPLES}/${
			calendar.name
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-|-$/g, '') || 'calendar'
		}`;
		rmSync(folder, { recursive: true, force: true });
		mkdirSync(folder, { recursive: true });
		files.forEach((file, index) =>
			writeFileSync(`${folder}/${String(index + 1).padStart(3, '0')}.ics`, file)
		);
	}
	// How the answer was shaped (tags only, never text), and how many events the calendar holds
	// at all, so an empty read can be told apart from an empty calendar.
	census.queryResponses = answered.length;
	census.queryShape = query.text
		.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
		.replace(/>[^<]+</g, '><')
		.slice(0, 600);
	const all = await propfind(calendar.url, 1, '<d:getetag/><d:getcontenttype/>');
	census.itemsInCalendar = responses(all.text).filter(
		({ href }) => !same(resolve(href, all.url), calendar.url)
	).length;

	let changes = null;
	if (calendar.syncToken) {
		const sync = await syncSince(calendar.url, calendar.syncToken);
		changes = { status: sync.status, changed: sync.changed.length, gone: sync.gone.length };
	}
	return { status: query.status, ms: query.ms, ...census, syncSinceListing: changes };
}

async function syncSince(url, token) {
	const response = await dav('REPORT', url, {
		depth: 1,
		body: `<?xml version="1.0" encoding="utf-8"?><d:sync-collection ${XMLNS}><d:sync-token>${token}</d:sync-token><d:sync-level>1</d:sync-level><d:prop><d:getetag/></d:prop></d:sync-collection>`
	});
	const all = responses(response.text);
	return {
		status: response.status,
		ms: response.ms,
		token: textOf(response.text, 'sync-token'),
		changed: all.filter((r) => !/ 404 /.test(r.status ?? '')).map((r) => r.href),
		gone: all.filter((r) => / 404 /.test(r.status ?? '')).map((r) => r.href)
	};
}

async function getEvent(url) {
	const response = await dav('GET', url);
	return {
		...response,
		event: response.status === 200 ? readFile(response.text).getFirstSubcomponent('vevent') : null
	};
}

async function writeTests(calendars) {
	const wanted = TEST_CALENDAR.trim().toLowerCase();
	const target = calendars.find((c) => c.name.trim().toLowerCase() === wanted);
	if (!target) {
		step(`Find the "${TEST_CALENDAR}" calendar`, false, {
			hint: `Make a calendar called "${TEST_CALENDAR}" in the Calendar app (in iCloud), then run again`
		});
		return;
	}
	if (!target.writable) {
		step(`"${TEST_CALENDAR}" can be written to`, false, {});
		return;
	}
	step(`Find the "${TEST_CALENDAR}" calendar`, true, {});

	const run = Math.random().toString(36).slice(2, 8);
	const now = stamp(new Date());
	const timed = { uid: `hb-spike-${run}-timed@home-base`, file: null };
	const allDay = { uid: `hb-spike-${run}-allday@home-base`, file: null };
	// Across the April 2027 daylight saving change (3am back to 2am), with a map pin and a link.
	timed.file = calendarFile([
		`UID:${timed.uid}`,
		`DTSTAMP:${now}`,
		'DTSTART;TZID=Australia/Sydney:20270404T013000',
		'DTEND;TZID=Australia/Sydney:20270404T033000',
		'SUMMARY:home base test: across the clock change',
		'LOCATION:Sydney Opera House\\nBennelong Point, Sydney NSW 2000',
		'X-APPLE-STRUCTURED-LOCATION;VALUE=URI;X-ADDRESS="Bennelong Point, Sydney NSW 2000";X-APPLE-RADIUS=100;X-TITLE="Sydney Opera House":geo:-33.856784,151.215297',
		'DESCRIPTION:Made by the home base calendar check. Safe to delete.',
		'URL:https://home-base.brenton-weaver.workers.dev/plans',
		'SEQUENCE:0',
		'TRANSP:OPAQUE'
	]);
	// Two whole days: 1 and 2 January (the end date is the day after).
	allDay.file = calendarFile([
		`UID:${allDay.uid}`,
		`DTSTAMP:${now}`,
		'DTSTART;VALUE=DATE:20270101',
		'DTEND;VALUE=DATE:20270103',
		'SUMMARY:home base test: two all-day days',
		'SEQUENCE:0',
		'TRANSP:TRANSPARENT'
	]);

	const before = target.syncToken;
	const made = [];
	for (const item of [timed, allDay]) {
		item.url = resolve(
			`${encodeURIComponent(item.uid)}.ics`,
			target.url.endsWith('/') ? target.url : `${target.url}/`
		);
		const put = await dav('PUT', item.url, { body: item.file, headers: { 'If-None-Match': '*' } });
		const ok = put.status === 201 || put.status === 204;
		if (ok) made.push(item);
		step(
			`Add a test event (${item === timed ? 'timed, across the clock change' : 'all-day, two days'})`,
			ok,
			{ status: put.status, ms: put.ms, etagOnSave: Boolean(put.etag) }
		);
	}
	if (!made.length) return;

	try {
		// What came back: does iCloud keep every field as sent?
		for (const item of made) {
			const got = await getEvent(item.url);
			item.etag = got.etag;
			if (!got.event) {
				step('Read the test event back', false, { status: got.status });
				continue;
			}
			const start = got.event.getFirstPropertyValue('dtstart');
			const end = got.event.getFirstPropertyValue('dtend');
			const kept = {};
			for (const field of [
				'summary',
				'location',
				'description',
				'url',
				'x-apple-structured-location',
				'transp'
			]) {
				const sent = readFile(item.file)
					.getFirstSubcomponent('vevent')
					.getFirstPropertyValue(field);
				if (sent != null)
					kept[field.toUpperCase()] =
						String(got.event.getFirstPropertyValue(field)) === String(sent);
			}
			const times =
				item === timed
					? {
							start: start.toJSDate().toISOString(),
							end: end.toJSDate().toISOString(),
							expected:
								'2027-04-03T14:30:00.000Z to 2027-04-03T17:30:00.000Z (3 hours, as the clock goes back)'
						}
					: {
							start: start.toString(),
							end: end.toString(),
							allDay: start.isDate,
							expected: '2027-01-01 to 2027-01-03, all-day'
						};
			const timesRight =
				item === timed
					? times.start === '2027-04-03T14:30:00.000Z' && times.end === '2027-04-03T17:30:00.000Z'
					: start.isDate && times.start === '2027-01-01' && times.end === '2027-01-03';
			step(
				`Read it back: fields kept, times right (${item === timed ? 'timed' : 'all-day'})`,
				timesRight && Object.values(kept).every(Boolean),
				{
					status: got.status,
					ms: got.ms,
					kept,
					times,
					addedByICloud: got.event
						.getAllProperties()
						.map((p) => p.name.toUpperCase())
						.filter(
							(name) => !item.file.includes(`\n${name}`) && !item.file.includes(`\r\n${name}`)
						)
				}
			);
		}

		if (before) {
			const sync = await syncSince(target.url, before);
			const seen = made.every((item) =>
				sync.changed.some((href) => same(resolve(href, target.url), item.url))
			);
			step('Ask only for what changed: both new events show up', sync.status === 207 && seen, {
				status: sync.status,
				ms: sync.ms,
				changed: sync.changed.length
			});
			target.syncToken = sync.token ?? before;
		} else {
			step('Ask only for what changed (sync token)', false, {
				hint: 'This calendar gave no sync token'
			});
		}

		if (PAUSE) {
			console.log(
				'\n  Have a look in the Calendar app now, in "' +
					TEST_CALENDAR +
					'":\n' +
					'  • Sun 4 April 2027, 1:30 to 3:30am, with a map of the Opera House and a link\n' +
					'  • Fri 1 and Sat 2 January 2027, all day\n'
			);
			const ask = createAsker({ input: process.stdin, output: process.stdout });
			const answer = (
				await ask.question('  Do both look right on your iPhone? (y/n, then Return) ')
			)
				.trim()
				.toLowerCase();
			ask.close();
			step('They look right in the Calendar app', answer.startsWith('y'), { answer });
		}

		// Edit with the saved version, then try again with an old one: the second must be refused.
		const edited = timed.file
			.replace('SUMMARY:home base test: across the clock change', 'SUMMARY:home base test: edited')
			.replace('SEQUENCE:0', 'SEQUENCE:1');
		if (timed.etag && made.includes(timed)) {
			const edit = await dav('PUT', timed.url, {
				body: edited,
				headers: { 'If-Match': timed.etag }
			});
			step(
				'Edit it, naming the version we saw',
				edit.status === 204 || edit.status === 201 || edit.status === 200,
				{ status: edit.status, ms: edit.ms }
			);
			const stale = await dav('PUT', timed.url, {
				body: timed.file,
				headers: { 'If-Match': timed.etag }
			});
			step('An edit from an old version is refused (no silent overwrite)', stale.status === 412, {
				status: stale.status,
				ms: stale.ms
			});
			const fresh = await getEvent(timed.url);
			timed.etag = fresh.etag;
		}
	} finally {
		for (const item of made) {
			const gone = await dav(
				'DELETE',
				item.url,
				item.etag ? { headers: { 'If-Match': item.etag } } : {}
			);
			step(
				`Delete the test event (${item === timed ? 'timed' : 'all-day'})`,
				gone.status === 204 || gone.status === 200,
				{ status: gone.status, ms: gone.ms }
			);
		}
		if (target.syncToken) {
			const sync = await syncSince(target.url, target.syncToken);
			step(
				'Deletions show up as gone',
				made.every((item) => sync.gone.some((href) => same(resolve(href, target.url), item.url))),
				{ status: sync.status, gone: sync.gone.length }
			);
		}
	}
}

/** Asks a question in the terminal; with `hidden`, what's typed or pasted isn't shown. */
function ask(question, hidden = false) {
	return new Promise((resolve) => {
		let muted = false;
		// Everything the prompt echoes goes through here, so a hidden answer never reaches the screen.
		const output = new Writable({
			write(chunk, encoding, done) {
				if (!muted) process.stdout.write(chunk, encoding);
				done();
			}
		});
		const prompt = createInterface({ input: process.stdin, output, terminal: true });
		prompt.question(question, (answer) => {
			muted = false;
			if (hidden) process.stdout.write('\n');
			prompt.close();
			resolve(answer.trim());
		});
		muted = hidden;
	});
}

async function main() {
	if (!process.env.APPLE_ID || !process.env.APPLE_APP_PASSWORD) {
		if (!process.stdin.isTTY) {
			console.error(
				'Run it in Terminal (it asks for your Apple Account email and password), or set APPLE_ID and APPLE_APP_PASSWORD.'
			);
			process.exit(1);
		}
		process.env.APPLE_ID ||= await ask('Apple Account email: ');
		process.env.APPLE_APP_PASSWORD ||= (
			await ask('App-specific password (paste it, it won’t show): ', true)
		).replace(/\s+/g, '');
		console.log('');
	}
	if (!process.env.APPLE_ID.includes('@') || !process.env.APPLE_APP_PASSWORD) {
		console.error('That needs an email address and the app-specific password. Try again.');
		process.exit(1);
	}
	console.log(
		`Checking ${new URL(BASE).host}${WRITE ? `, with write tests in "${TEST_CALENDAR}"` : ' (reading only)'}\n`
	);
	const home = await discover();
	if (home) {
		const calendars = await listCalendars(home);
		for (const calendar of calendars.filter((c) => c.events && !c.subscribed)) {
			const read = await readCalendar(calendar);
			step(
				`Read "${calendar.name}" (${calendar.shared}${calendar.writable ? '' : ', read-only'})`,
				read.status === 207 && (read.queryResponses === 0 || read.events > 0),
				{
					ms: read.ms,
					events: read.events,
					repeating: read.repeating,
					allDay: read.allDay,
					itemsInCalendar: read.itemsInCalendar,
					parseCpuMs: read.parseCpuMs
				}
			);
			report.calendars.push({
				name: calendar.name,
				shared: calendar.shared,
				writable: calendar.writable,
				colour: calendar.colour,
				syncTokens: Boolean(calendar.syncToken),
				next90Days: { ...read, fields: read.fields }
			});
		}
		for (const calendar of calendars.filter((c) => !c.events || c.subscribed)) {
			report.calendars.push({
				name: calendar.name,
				skipped: calendar.subscribed ? 'a subscription' : 'not for events'
			});
		}
		if (WRITE) await writeTests(calendars);
	}
	report.failures = failures;
	writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2) + '\n');
	console.log(
		`\n${failures ? `${failures} check${failures === 1 ? '' : 's'} failed` : 'Every check passed'}. Report: ${REPORT_FILE} (no event details in it)`
	);
	process.exitCode = failures ? 1 : 0;
}

await main().catch((problem) => {
	console.error(problem instanceof Error ? problem.message : problem);
	process.exit(1);
});
