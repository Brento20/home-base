/**
 * A stand-in iCloud calendar server for tests: answers the requests caldav.ts sends, the way
 * iCloud does (absolute addresses on another host, calendar data in CDATA, quoted etags, and
 * writes refused with 412 when the version they name is out of date).
 * Not used by the app.
 */

export interface StandInEvent {
	/** File name in the calendar, like "abc.ics". */
	name: string;
	etag: string;
	data: string;
	/** For the time-range query: when its occurrences start and end (instants). */
	from: number;
	until: number;
}

export interface StandInCalendar {
	id: string;
	name: string;
	colour?: string;
	ctag: string;
	events: StandInEvent[];
	/** Reminders only. */
	tasks?: boolean;
	/** Shared with this account read-only. */
	readOnly?: boolean;
}

export interface StandIn {
	fetch: typeof fetch;
	calendars: StandInCalendar[];
	/** The requests seen: method and path. */
	seen: string[];
	password: string;
	/** Answer everything with this status instead (a 503, say). */
	down?: number;
	/** How many events have been written. */
	writes?: number;
}

const PRINCIPAL = '/1234/principal/';
const HOME = '/1234/calendars/';
export const STAND_IN_BASE = 'https://caldav.example.test/';
const DATA_HOST = 'https://p01-caldav.example.test';

const multistatus = (body: string) =>
	`<?xml version="1.0" encoding="UTF-8"?><multistatus xmlns="DAV:">${body}</multistatus>`;
const ok = (href: string, props: string) =>
	`<response><href>${href}</href><propstat><prop>${props}</prop><status>HTTP/1.1 200 OK</status></propstat></response>`;

const parseStamp = (stamp: string) =>
	Date.UTC(
		Number(stamp.slice(0, 4)),
		Number(stamp.slice(4, 6)) - 1,
		Number(stamp.slice(6, 8)),
		Number(stamp.slice(9, 11)),
		Number(stamp.slice(11, 13)),
		Number(stamp.slice(13, 15))
	);

export function standIn(calendars: StandInCalendar[], password = 'abcd-efgh-ijkl-mnop'): StandIn {
	const server: StandIn = { calendars, seen: [], password, fetch: null! };
	server.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(String(input));
		const method = init?.method ?? 'GET';
		const body = String(init?.body ?? '');
		server.seen.push(`${method} ${url.pathname}`);
		const answer = (status: number, text = '', headers: Record<string, string> = {}) =>
			new Response(status === 204 ? null : text, { status, headers });
		if (server.down) return answer(server.down);
		const auth = new Headers(init?.headers).get('authorization') ?? '';
		const [, password] = atob(auth.replace(/^Basic /, '')).split(':');
		if (password !== server.password) return answer(401);

		if (method === 'PROPFIND' && url.pathname === '/')
			return answer(
				207,
				multistatus(
					ok('/', `<current-user-principal><href>${PRINCIPAL}</href></current-user-principal>`)
				)
			);
		if (method === 'PROPFIND' && url.pathname === PRINCIPAL)
			return answer(
				207,
				multistatus(
					ok(
						PRINCIPAL,
						`<calendar-home-set xmlns="urn:ietf:params:xml:ns:caldav"><href xmlns="DAV:">${DATA_HOST}${HOME}</href></calendar-home-set>`
					)
				)
			);
		if (method === 'PROPFIND' && url.pathname === HOME)
			return answer(
				207,
				multistatus(
					ok(HOME, '<resourcetype><collection/></resourcetype>') +
						server.calendars
							.map((calendar) =>
								ok(
									`${HOME}${calendar.id}/`,
									`<displayname>${calendar.name.replace(/&/g, '&amp;')}</displayname><resourcetype><collection/><calendar xmlns="urn:ietf:params:xml:ns:caldav"/></resourcetype><current-user-privilege-set><privilege><read/></privilege>${calendar.readOnly ? '' : '<privilege><write/></privilege>'}</current-user-privilege-set><getctag xmlns="http://calendarserver.org/ns/">${calendar.ctag}</getctag><supported-calendar-component-set xmlns="urn:ietf:params:xml:ns:caldav"><comp name="${calendar.tasks ? 'VTODO' : 'VEVENT'}"/></supported-calendar-component-set>${calendar.colour ? `<calendar-color xmlns="http://apple.com/ns/ical/">${calendar.colour}</calendar-color>` : ''}`
								)
							)
							.join('')
				)
			);

		if (method === 'PUT' || method === 'DELETE') {
			const [, folder, name] = /^\/1234\/calendars\/([^/]+)\/([^/]+)$/.exec(url.pathname) ?? [];
			const target = server.calendars.find((each) => each.id === folder);
			if (!target) return answer(404);
			if (target.readOnly) return answer(403);
			const headers = new Headers(init?.headers);
			const ifMatch = headers.get('if-match')?.replace(/"/g, '');
			const existing = target.events.find((event) => event.name === name);
			if (headers.get('if-none-match') === '*' && existing) return answer(412);
			if (ifMatch && existing?.etag !== ifMatch) return answer(existing ? 412 : 404);
			if (method === 'DELETE') {
				if (!existing) return answer(404);
				target.events = target.events.filter((event) => event !== existing);
				target.ctag = `${target.ctag}+`;
				return answer(204);
			}
			const etag = `${name}-${(server.writes = (server.writes ?? 0) + 1)}`;
			const written = { name, etag, data: body, from: 0, until: 8.64e15 };
			target.events = [...target.events.filter((event) => event !== existing), written];
			target.ctag = `${target.ctag}+`;
			return answer(existing ? 204 : 201, '', { etag: `"${etag}"` });
		}

		const calendar = server.calendars.find((each) => url.pathname === `${HOME}${each.id}/`);
		if (!calendar) return answer(404);
		const eventHref = (event: StandInEvent) => `${HOME}${calendar.id}/${event.name}`;
		if (method === 'PROPFIND')
			return answer(
				207,
				multistatus(
					ok(
						url.pathname,
						`<getctag xmlns="http://calendarserver.org/ns/">${calendar.ctag}</getctag>`
					)
				)
			);
		if (method === 'REPORT' && body.includes('calendar-query')) {
			const range = /start="(\w+)" end="(\w+)"/.exec(body)!;
			const from = parseStamp(range[1]);
			const until = parseStamp(range[2]);
			return answer(
				207,
				multistatus(
					ok(url.pathname, '<getetag/>').replace('<getetag/>', '') +
						calendar.events
							.filter((event) => event.from < until && event.until > from)
							.map((event) => ok(eventHref(event), `<getetag>"${event.etag}"</getetag>`))
							.join('')
				)
			);
		}
		if (method === 'REPORT' && body.includes('calendar-multiget')) {
			const wanted = [...body.matchAll(/<d:href>([^<]+)<\/d:href>/g)].map((match) => match[1]);
			return answer(
				207,
				multistatus(
					calendar.events
						.filter((event) => wanted.includes(eventHref(event)))
						.map((event) =>
							ok(
								eventHref(event),
								`<getetag>"${event.etag}"</getetag><calendar-data xmlns="urn:ietf:params:xml:ns:caldav"><![CDATA[${event.data}]]></calendar-data>`
							)
						)
						.join('')
				)
			);
		}
		return answer(400);
	}) as typeof fetch;
	return server;
}

/** A calendar file with one event, Apple's way. */
export function appleEvent({
	uid,
	title,
	start,
	end,
	extra = []
}: {
	uid: string;
	title: string;
	start: string;
	end: string;
	extra?: string[];
}) {
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Apple Inc.//iPhone OS 26.1//EN',
		'BEGIN:VEVENT',
		`UID:${uid}`,
		`DTSTART;TZID=Australia/Sydney:${start}`,
		`DTEND;TZID=Australia/Sydney:${end}`,
		`SUMMARY:${title}`,
		...extra,
		'END:VEVENT',
		'END:VCALENDAR',
		''
	].join('\r\n');
}
