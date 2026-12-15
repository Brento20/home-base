import { dbError } from '#lib/server/db.js';
import { myId } from '#lib/features/household/household.server.js';
import { isLinkToken, sampleLinkToken } from '#lib/link-token.js';
import type { HealthSample } from './health.js';

/**
 * The Shortcut's key and the readings it sends. The key is made by the database and shown once;
 * the readings are the person's own (health_samples, owner-only).
 */

/** Sample mode: one key, and readings in memory. */
const sample: {
	key: string | null;
	at: string | null;
	note: string | null;
	samples: HealthSample[];
} = { key: null, at: null, note: null, samples: [] };

export interface HealthLink {
	since: string;
	lastPostAt: string | null;
	/** What the last post couldn't use, in plain words. */
	lastNote: string | null;
}

export async function myHealthLink(locals: App.Locals): Promise<HealthLink | null> {
	if (!locals.supabase)
		return sample.key
			? { since: new Date().toISOString(), lastPostAt: sample.at, lastNote: sample.note }
			: null;
	const { data, error: problem } = await locals.supabase
		.from('health_links')
		.select('created_at, last_post_at, last_post_note')
		.eq('profile_id', myId(locals))
		.maybeSingle();
	if (problem) {
		console.error('[health] link', problem.code);
		return null;
	}
	return data
		? {
				since: data.created_at as string,
				lastPostAt: (data.last_post_at as string | null) ?? null,
				lastNote: (data.last_post_note as string | null) ?? null
			}
		: null;
}

/** A new key for the Shortcut (the old one stops working). Shown once. */
export async function createHealthKey(locals: App.Locals): Promise<string> {
	if (!locals.supabase) {
		sample.key = sampleLinkToken();
		return sample.key;
	}
	const { data, error: problem } = await locals.supabase.rpc('create_health_key');
	if (problem) dbError(problem);
	return data as string;
}

/** Stops the Shortcut, and (if asked) forgets every reading. */
export async function disconnectHealth(locals: App.Locals, { forget = false } = {}) {
	if (!locals.supabase) {
		sample.key = null;
		if (forget) sample.samples = [];
		return;
	}
	const me = myId(locals);
	const { error: problem } = await locals.supabase
		.from('health_links')
		.delete()
		.eq('profile_id', me);
	if (problem) dbError(problem);
	if (forget) {
		const { error: forgetting } = await locals.supabase
			.from('health_samples')
			.delete()
			.eq('profile_id', me);
		if (forgetting) dbError(forgetting);
	}
}

/** The Shortcut's post, already checked (readHealthPost). Null when the key isn't known. */
export async function postHealth(
	locals: App.Locals,
	token: string,
	samples: HealthSample[],
	note: string | null = null
): Promise<number | null> {
	if (!isLinkToken(token)) return null;
	if (!locals.supabase) {
		if (!sample.key || token !== sample.key) return null;
		for (const given of samples) {
			// As the database keeps them: in UTC, so the same moment is the same reading.
			const reading = { ...given, at: new Date(given.at).toISOString() };
			const index = sample.samples.findIndex(
				(entry) => entry.kind === reading.kind && entry.at === reading.at
			);
			if (index >= 0) sample.samples[index] = reading;
			else sample.samples.push(reading);
		}
		sample.at = new Date().toISOString();
		sample.note = note;
		return samples.length;
	}
	const { data, error: problem } = await locals.supabase.rpc('post_health_samples', {
		token,
		samples,
		note
	});
	if (problem) {
		if (problem.code === '28000') return null;
		dbError(problem);
	}
	return (data as number) ?? 0;
}

/** Your readings between two times (ISO), oldest first. */
export async function myHealth(
	locals: App.Locals,
	from: string,
	to = new Date(Date.now() + 86_400_000).toISOString()
): Promise<HealthSample[]> {
	if (!locals.supabase)
		return sample.samples
			.filter((entry) => entry.at >= from && entry.at <= to)
			.sort((a, b) => a.at.localeCompare(b.at));
	const { data, error: problem } = await locals.supabase
		.from('health_samples')
		.select('kind, at, value')
		.eq('profile_id', myId(locals))
		.gte('at', from)
		.lte('at', to)
		.order('at')
		.limit(20000);
	if (problem) {
		console.error('[health] read', problem.code);
		return [];
	}
	return (data ?? []).map((row) => ({
		kind: row.kind as HealthSample['kind'],
		at: row.at as string,
		value: row.value as number
	}));
}

/** For tests in sample mode. */
export const sampleHealth = sample;
