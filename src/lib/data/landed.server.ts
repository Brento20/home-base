import type { RequestEvent } from '@sveltejs/kit';
import { stringify } from 'devalue';
import {
	monthFor,
	PLANS_VIEW_COOKIE,
	plansView,
	SCREENS,
	type ScreenName
} from '#lib/screens/compose.js';
import { PAGES, pageKey, type DataKey, type PageName } from './domains.js';
import { readData } from './readers.server.js';

/**
 * A save in one round trip. A form saved from the phone (an enhanced action) answers with what
 * the page you land on shows, read after the change: the page the form was on for a save that
 * stays, or the page a redirect sends you to. The phone puts those pieces straight into its copy
 * (save.svelte.ts), so landing there asks the server for nothing. Without it, every save was two
 * trips: the save, then the reload.
 *
 * Done in hooks.server.ts for every action, so no action has to know about it. A form posted
 * without JavaScript gets the plain redirect, as before.
 */

/** The tabs, by address: their data is built from shared pieces (compose.ts). */
const TABS: Record<string, ScreenName[]> = {
	'/': ['today', 'feed'],
	'/plans': ['plans'],
	'/lists': ['lists'],
	'/lists/tasks': ['tasks'],
	'/money': ['money'],
	'/home': ['home']
};

/** The pieces the page at this address is drawn from. */
export function keysForAddress(url: URL, cookies: RequestEvent['cookies']): DataKey[] {
	const path = url.pathname.replace(/(.)\/$/, '$1');
	const tabs = TABS[path];
	if (tabs) {
		const view = plansView(url, cookies.get(PLANS_VIEW_COOKIE));
		const month = monthFor(url);
		return [...new Set(tabs.flatMap((name) => SCREENS[name].keys(url, view, month)))];
	}
	const keys: DataKey[] = [];
	for (const [name, page] of Object.entries(PAGES) as [
		PageName,
		{ route: string; search?: boolean }
	][]) {
		const names: string[] = [];
		const pattern = new RegExp(
			`^${page.route.replace(/\[(\w+)\]/g, (_, param: string) => (names.push(param), '([^/]+)'))}$`
		);
		const found = pattern.exec(path);
		if (!found) continue;
		const params = Object.fromEntries(
			names.map((param, index) => [param, decodeURIComponent(found[index + 1])])
		);
		keys.push(pageKey(name, params, url.search));
	}
	return keys;
}

/** What an enhanced action's answer carries: the pieces for where you land. */
export async function withLanded(event: RequestEvent, response: Response): Promise<Response> {
	if (
		event.request.method !== 'POST' ||
		event.request.headers.get('x-sveltekit-action') !== 'true' ||
		!response.ok ||
		!response.headers.get('content-type')?.includes('application/json')
	)
		return response;
	let result: { type?: string; location?: string };
	try {
		result = await response.clone().json();
	} catch {
		return response;
	}
	if (result.type !== 'success' && result.type !== 'redirect') return response;

	const where = new URL(result.type === 'redirect' ? result.location! : event.url.href, event.url);
	if (where.origin !== event.url.origin) return response;
	// The action's own name ("?/save") isn't part of the page's address.
	for (const name of [...where.searchParams.keys()])
		if (name.startsWith('/')) where.searchParams.delete(name);
	const keys = keysForAddress(where, event.cookies);
	if (!keys.length) return response;

	const settled = await Promise.allSettled(keys.map((key) => readData(event, key)));
	const pieces: Record<string, unknown> = {};
	keys.forEach((key, index) => {
		const read = settled[index];
		if (read.status === 'fulfilled') pieces[key] = read.value;
	});
	const headers = new Headers(response.headers);
	headers.delete('content-length');
	// devalue, as /data sends: the phone reads it with the same parse.
	return new Response(JSON.stringify({ ...result, landed: stringify(pieces) }), {
		status: response.status,
		headers
	});
}
