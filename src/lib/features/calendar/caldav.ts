/**
 * Talking to iCloud's calendar server (CalDAV), the few requests calendar sync needs: find an
 * account's calendars, ask which events a calendar has in a window (just their addresses and
 * versions), fetch the ones that changed, and write or delete one, refused if it changed since
 * home base last read it. Proven against a real account by
 * tools/caldav-spike.mjs, which this follows.
 *
 * The answers are XML, read here with a few patterns rather than a parser: they're small, the
 * shape is fixed, and a Worker gets 10 ms of CPU. iCloud wraps calendar data in CDATA.
 *
 * `fetch` is passed in, so tests run it against a stand-in server.
 */

export const ICLOUD = 'https://caldav.icloud.com/';

/** What went wrong, in the terms sync acts on. */
export type DavProblem =
	/** The password stopped working (revoked, or the Apple Account password changed). */
	| 'signed-out'
	/** iCloud didn't answer, or answered with an error of its own. Try again later. */
	| 'unreachable'
	/** The calendar isn't there any more, or the event isn't. */
	| 'gone'
	/** The event changed in iCloud since home base last read it (412). */
	| 'conflict'
	/** Anything else iCloud turned down. */
	| 'refused';

export class DavError extends Error {
	constructor(
		readonly problem: DavProblem,
		readonly status: number
	) {
		super(`CalDAV ${problem} (${status})`);
	}
}

export interface RemoteCalendar {
	url: string;
	name: string;
	/** "#RRGGBB", or null. */
	colour: string | null;
	ctag: string | null;
	/** It holds events (not only reminders). */
	events: boolean;
	/** This account can change its events. */
	writable: boolean;
}

export interface EventVersion {
	/** The event's full address. */
	href: string;
	etag: string;
}

export interface EventFile extends EventVersion {
	data: string;
}

const NS =
	'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:cs="http://calendarserver.org/ns/" xmlns:a="http://apple.com/ns/ical/"';

// ---------------------------------------------------------------- reading the XML

function decode(text: string) {
	return text
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
		.replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
		.replace(/&amp;/g, '&');
}

/** Elements named `name` (any namespace prefix), as their inner XML. */
function elements(xml: string, name: string) {
	const pattern = new RegExp(
		`<(?:[\\w.-]+:)?${name}\\b[^>]*?(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}>)`,
		'g'
	);
	return [...xml.matchAll(pattern)].map((match) => match[1] ?? '');
}

const first = (xml: string, name: string): string | undefined => elements(xml, name)[0];

/** An element's text: CDATA as it is, anything else with its tags dropped and entities decoded. */
function textOf(xml: string, name: string): string | null {
	const inner = first(xml, name);
	if (inner == null) return null;
	const cdata = [...inner.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)];
	if (cdata.length)
		return cdata
			.map((part) => part[1])
			.join('')
			.trim();
	return decode(inner.replace(/<[^>]+>/g, '')).trim();
}

/** A multistatus answer as its responses: address, the properties that came back, own status. */
function responses(xml: string) {
	return elements(xml, 'response').map((block) => ({
		href: textOf(block, 'href') ?? '',
		props: elements(block, 'propstat')
			.filter((propstat) => / 200 /.test(textOf(propstat, 'status') ?? ''))
			.map((propstat) => first(propstat, 'prop') ?? '')
			.join(''),
		status: textOf(block, 'status')
	}));
}

/** Apple's colours come as #RRGGBBAA; home base keeps #RRGGBB. */
function colourOf(value: string | null) {
	const match = /^#?([0-9a-f]{6})/i.exec(value ?? '');
	return match ? `#${match[1].toUpperCase()}` : null;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** An instant as CalDAV's UTC form: 20261207T130000Z. */
const stamp = (instant: number) => {
	const date = new Date(instant);
	return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(
		date.getUTCHours()
	)}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
};

/** The same address, however the server spells it (one may write @ as %40). */
export const sameAddress = (a: string, b: string) => {
	try {
		return decodeURIComponent(new URL(a).pathname) === decodeURIComponent(new URL(b).pathname);
	} catch {
		return a === b;
	}
};

/** An etag without the quotes some servers put round it and some don't. */
const plainEtag = (etag: string | null) => (etag ?? '').replace(/^W\//, '').replace(/"/g, '');

// ---------------------------------------------------------------- talking

/** What an HTTP status means for sync. A 403 on a write is a calendar shared read-only. */
function problemFor(status: number) {
	if (status === 401) return new DavError('signed-out', status);
	if (status === 403) return new DavError('refused', status);
	if (status === 404 || status === 410) return new DavError('gone', status);
	if (status === 412) return new DavError('conflict', status);
	if (status >= 500 || status === 429) return new DavError('unreachable', status);
	return new DavError('refused', status);
}

function basic(appleId: string, password: string) {
	const bytes = new TextEncoder().encode(`${appleId}:${password}`);
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return `Basic ${btoa(binary)}`;
}

/** How long one request may take before it's given up on. */
const TIMEOUT_MS = 15_000;

export function caldav(
	{ appleId, password }: { appleId: string; password: string },
	fetchFn: typeof fetch = fetch,
	base = ICLOUD
) {
	const authorization = basic(appleId, password);

	async function dav(method: string, url: string, depth: 0 | 1, body: string) {
		let response: Response;
		try {
			response = await fetchFn(url, {
				method,
				headers: {
					Authorization: authorization,
					Depth: String(depth),
					'Content-Type': 'application/xml; charset=utf-8'
				},
				body,
				redirect: 'follow',
				signal: AbortSignal.timeout(TIMEOUT_MS)
			});
		} catch {
			throw new DavError('unreachable', 0);
		}
		const text = await response.text().catch(() => '');
		if (response.status === 207) return { text, url: response.url || url };
		throw problemFor(response.status);
	}

	/** Writes or deletes one event: its new version (when iCloud says), or a DavError. */
	async function change(
		method: 'PUT' | 'DELETE',
		href: string,
		headers: Record<string, string>,
		body?: string
	) {
		let response: Response;
		try {
			response = await fetchFn(href, {
				method,
				headers: { Authorization: authorization, ...headers },
				body,
				signal: AbortSignal.timeout(TIMEOUT_MS)
			});
		} catch {
			throw new DavError('unreachable', 0);
		}
		await response.text().catch(() => '');
		if (response.ok)
			return {
				etag: response.headers.get('etag') ? plainEtag(response.headers.get('etag')) : null
			};
		throw problemFor(response.status);
	}

	const propfind = (url: string, depth: 0 | 1, props: string) =>
		dav(
			'PROPFIND',
			url,
			depth,
			`<?xml version="1.0" encoding="utf-8"?><d:propfind ${NS}><d:prop>${props}</d:prop></d:propfind>`
		);

	return {
		/** Signs in and finds where the account's calendars live. */
		async home(): Promise<string> {
			const root = await propfind(base, 0, '<d:current-user-principal/>');
			const principal = textOf(responses(root.text)[0]?.props ?? '', 'current-user-principal');
			if (!principal) throw new DavError('refused', 207);
			const principalUrl = new URL(principal, root.url).toString();
			const home = await propfind(principalUrl, 0, '<c:calendar-home-set/>');
			const homeHref = textOf(responses(home.text)[0]?.props ?? '', 'calendar-home-set');
			if (!homeHref) throw new DavError('refused', 207);
			return new URL(homeHref, home.url).toString();
		},

		/** The account's calendars, shared ones included. */
		async calendars(home: string): Promise<RemoteCalendar[]> {
			const list = await propfind(
				home,
				1,
				'<d:displayname/><d:resourcetype/><d:current-user-privilege-set/><cs:getctag/><c:supported-calendar-component-set/><a:calendar-color/>'
			);
			return responses(list.text)
				.filter(({ props }) => first(first(props, 'resourcetype') ?? '', 'calendar') != null)
				.map(({ href, props }) => {
					const components = first(props, 'supported-calendar-component-set') ?? '';
					const privileges = first(props, 'current-user-privilege-set') ?? '';
					return {
						url: new URL(href, list.url).toString(),
						name: (textOf(props, 'displayname') ?? '').slice(0, 200),
						colour: colourOf(textOf(props, 'calendar-color')),
						ctag: textOf(props, 'getctag'),
						events: !components || /VEVENT/i.test(components),
						writable: /<(?:[\w-]+:)?(all|write|write-content)\b/.test(privileges)
					};
				});
		},

		/** The calendar's change tag: the same tag means nothing in it has changed. */
		async ctag(url: string): Promise<string | null> {
			const answer = await propfind(url, 0, '<cs:getctag/>');
			return textOf(responses(answer.text)[0]?.props ?? '', 'getctag');
		},

		/** Every event with an occurrence between two instants: addresses and versions only. */
		async window(url: string, from: number, until: number): Promise<EventVersion[]> {
			const answer = await dav(
				'REPORT',
				url,
				1,
				`<?xml version="1.0" encoding="utf-8"?><c:calendar-query ${NS}><d:prop><d:getetag/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${stamp(from)}" end="${stamp(until)}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`
			);
			return responses(answer.text)
				.filter(({ href, props }) => href && first(props, 'getetag') != null)
				.map(({ href, props }) => ({
					href: new URL(href, answer.url).toString(),
					etag: plainEtag(textOf(props, 'getetag'))
				}))
				.filter(({ href }) => !sameAddress(href, url));
		},

		/** These events' files, in one request. Ones that have gone since are left out. */
		async events(url: string, hrefs: string[]): Promise<EventFile[]> {
			if (!hrefs.length) return [];
			const wanted = hrefs
				.map((href) => `<d:href>${new URL(href).pathname.replace(/&/g, '&amp;')}</d:href>`)
				.join('');
			const answer = await dav(
				'REPORT',
				url,
				1,
				`<?xml version="1.0" encoding="utf-8"?><c:calendar-multiget ${NS}><d:prop><d:getetag/><c:calendar-data/></d:prop>${wanted}</c:calendar-multiget>`
			);
			const files: EventFile[] = [];
			for (const { href, props } of responses(answer.text)) {
				const data = textOf(props, 'calendar-data');
				if (!href || !data) continue;
				files.push({
					href: new URL(href, answer.url).toString(),
					etag: plainEtag(textOf(props, 'getetag')),
					data
				});
			}
			return files;
		},

		/**
		 * Writes an event: over the version `etag` names (refused with 'conflict' if it changed
		 * since), or as a new event when `etag` is null (refused if one is already there).
		 */
		put(href: string, data: string, etag: string | null) {
			return change(
				'PUT',
				href,
				{
					'Content-Type': 'text/calendar; charset=utf-8',
					...(etag ? { 'If-Match': `"${etag}"` } : { 'If-None-Match': '*' })
				},
				data
			);
		},

		/** Deletes an event, refused with 'conflict' if it changed since `etag`. */
		remove(href: string, etag: string | null) {
			return change('DELETE', href, etag ? { 'If-Match': `"${etag}"` } : {});
		}
	};
}

export type CalDav = ReturnType<typeof caldav>;
