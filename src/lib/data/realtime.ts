import { invalidate } from '$app/navigation';
import { RealtimeClient, type RealtimeChannel } from '@supabase/realtime-js';
import { refresh } from '#lib/ui/save.svelte.js';
import { savedHereLately, staleDomains } from './client.js';

/**
 * Hearing about changes made on other phones (supabase/migrations/20261204000000_realtime_changes.sql):
 * the database sends a small message on the home's private Realtime channel, and the person's
 * own, naming which kinds of data changed. Those are marked stale (client.ts) and whatever on
 * screen shows them reloads, in one request. Nothing about the change itself travels this way.
 *
 * Connected while the app is on screen; on coming back the channels reopen, and the return to the
 * app (live-refresh.ts) catches anything missed meanwhile. While it's connected, Today's
 * once-a-minute check isn't needed (`hearing`).
 */

interface Access {
	url: string;
	key: string;
	token: string;
	channels: string[];
}

let client: RealtimeClient | null = null;
let channels: RealtimeChannel[] = [];
const joined = new Set<string>();

/** Whether this phone is hearing its home's changes right now. */
export const hearing = () => joined.size > 0;

async function access(): Promise<Access | null> {
	try {
		const response = await fetch('/realtime', { headers: { accept: 'application/json' } });
		if (response.status !== 200) return null;
		return (await response.json()) as Access;
	} catch {
		return null;
	}
}

// Messages that arrive close together make one reload.
let pending = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

function heard(domains: unknown) {
	if (!Array.isArray(domains)) return;
	const now = Date.now();
	for (const domain of domains) {
		if (typeof domain !== 'string') continue;
		// This phone's own save echoing back: already reloaded.
		if (savedHereLately(domain, now)) continue;
		pending.add(domain);
	}
	if (!pending.size || timer) return;
	timer = setTimeout(async () => {
		timer = null;
		const changed = [...pending];
		pending = new Set();
		await staleDomains(changed);
		// The badges on the tab bar come from the layout.
		if (changed.includes('notifications') || changed.includes('people'))
			void invalidate('app:unread').catch(() => {});
		// Not while someone's typing: what they're editing stays put, and the next visit is fresh.
		const active = document.activeElement;
		if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) return;
		await refresh(changed.map((domain) => `data:${domain}`));
	}, 300);
}

async function connect() {
	if (client) return;
	const first = await access();
	if (!first || client) return;
	client = new RealtimeClient(`${first.url.replace(/^http/, 'ws')}/realtime/v1`, {
		params: { apikey: first.key },
		// Realtime asks again before the token runs out.
		accessToken: async () => (await access())?.token ?? null
	});
	await client.setAuth(first.token);
	channels = first.channels.map((topic) =>
		client!
			.channel(topic, { config: { private: true } })
			.on('broadcast', { event: 'changed' }, (message) => heard(message.payload?.domains))
			.subscribe((status) => {
				if (status === 'SUBSCRIBED') joined.add(topic);
				else joined.delete(topic);
			})
	);
}

function disconnect() {
	for (const channel of channels) void client?.removeChannel(channel).catch(() => {});
	channels = [];
	joined.clear();
	client?.disconnect();
	client = null;
}

/** Starts listening; returns the cleanup. */
export function startRealtime() {
	const onVisibility = () => {
		if (document.visibilityState === 'visible') void connect().catch(() => {});
		else disconnect();
	};
	document.addEventListener('visibilitychange', onVisibility);
	// A network blip while connecting: the next time the app is shown tries again.
	if (document.visibilityState === 'visible') void connect().catch(() => {});
	return () => {
		document.removeEventListener('visibilitychange', onVisibility);
		disconnect();
	};
}
