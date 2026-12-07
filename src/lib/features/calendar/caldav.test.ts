import { describe, expect, it } from 'vitest';
import { caldav, DavError } from './caldav.js';
import { appleEvent, STAND_IN_BASE, standIn } from './stand-in.js';

const account = { appleId: 'brenton@example.com', password: 'abcd-efgh-ijkl-mnop' };

const shared = {
	id: 'shared',
	name: 'Chris & Brenton',
	colour: '#1BADF8FF',
	ctag: 'ctag-1',
	events: [
		{
			name: 'one.ics',
			etag: 'e1',
			data: appleEvent({
				uid: 'one',
				title: 'Dinner',
				start: '20261212T190000',
				end: '20261212T210000'
			}),
			from: Date.parse('2026-12-12T08:00:00Z'),
			until: Date.parse('2026-12-12T10:00:00Z')
		},
		{
			name: 'two.ics',
			etag: 'e2',
			data: appleEvent({
				uid: 'two',
				title: 'Later',
				start: '20270612T190000',
				end: '20270612T210000'
			}),
			from: Date.parse('2027-06-12T09:00:00Z'),
			until: Date.parse('2027-06-12T11:00:00Z')
		}
	]
};
const reminders = { id: 'tasks', name: 'Reminders', ctag: 'r', events: [], tasks: true };

describe('caldav', () => {
	it('finds the calendars, with names, colours and change tags', async () => {
		const server = standIn([shared, reminders]);
		const dav = caldav(account, server.fetch, STAND_IN_BASE);
		const home = await dav.home();
		expect(home).toBe('https://p01-caldav.example.test/1234/calendars/');
		const calendars = await dav.calendars(home);
		expect(calendars).toEqual([
			{
				url: 'https://p01-caldav.example.test/1234/calendars/shared/',
				name: 'Chris & Brenton',
				colour: '#1BADF8',
				ctag: 'ctag-1',
				events: true,
				writable: true
			},
			expect.objectContaining({ name: 'Reminders', events: false })
		]);
	});

	it('asks for a window, then fetches the files it names', async () => {
		const server = standIn([shared]);
		const dav = caldav(account, server.fetch, STAND_IN_BASE);
		const url = 'https://p01-caldav.example.test/1234/calendars/shared/';
		expect(await dav.ctag(url)).toBe('ctag-1');
		const inWindow = await dav.window(url, Date.parse('2026-12-01'), Date.parse('2027-03-01'));
		expect(inWindow).toEqual([{ href: `${url}one.ics`, etag: 'e1' }]);
		const files = await dav.events(
			url,
			inWindow.map((each) => each.href)
		);
		expect(files).toHaveLength(1);
		expect(files[0]).toMatchObject({ href: `${url}one.ics`, etag: 'e1' });
		expect(files[0].data).toContain('SUMMARY:Dinner');
		expect(await dav.events(url, [])).toEqual([]);
	});

	it('says what went wrong in terms sync acts on', async () => {
		const server = standIn([shared]);
		const wrong = caldav(
			{ ...account, password: 'zzzz-zzzz-zzzz-zzzz' },
			server.fetch,
			STAND_IN_BASE
		);
		await expect(wrong.home()).rejects.toMatchObject({ problem: 'signed-out', status: 401 });

		const dav = caldav(account, server.fetch, STAND_IN_BASE);
		await expect(
			dav.ctag('https://p01-caldav.example.test/1234/calendars/gone/')
		).rejects.toMatchObject({
			problem: 'gone'
		});
		server.down = 503;
		await expect(dav.home()).rejects.toBeInstanceOf(DavError);
		await expect(dav.home()).rejects.toMatchObject({ problem: 'unreachable' });

		const offline = caldav(account, (() =>
			Promise.reject(new TypeError('offline'))) as typeof fetch);
		await expect(offline.home()).rejects.toMatchObject({ problem: 'unreachable', status: 0 });
	});

	it('signs in with the email and password as UTF-8', async () => {
		let sent = '';
		const spy = (async (_: RequestInfo | URL, init?: RequestInit) => {
			sent = new Headers(init?.headers).get('authorization') ?? '';
			return new Response('', { status: 401 });
		}) as typeof fetch;
		await caldav({ appleId: 'zoë@example.com', password: 'p' }, spy)
			.home()
			.catch(() => {});
		const bytes = Uint8Array.from(atob(sent.replace('Basic ', '')), (char) => char.charCodeAt(0));
		expect(new TextDecoder().decode(bytes)).toBe('zoë@example.com:p');
	});
});
