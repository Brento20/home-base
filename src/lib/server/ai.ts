/**
 * The AI helpers' one door to Claude. Server-only: the key never reaches the browser.
 *
 * Everything here is optional and allowed to fail. Each helper fills in an ordinary form for a
 * person to check and save, so when this returns null (no key, a timeout, an odd answer), the
 * page just shows the form empty with a friendly "enter it manually" line (AI_OOPS in voice.ts).
 */
import { ANTHROPIC_API_KEY, ANTHROPIC_BASE_URL } from '$app/env/private';
import { getRequestEvent } from '$app/server';
import { aiLimiter } from './background.js';

/** False when no key is set: the helpers hide, and every form works by hand as before. */
export const aiConfigured = Boolean(ANTHROPIC_API_KEY);

/** Quick text jobs (quick add, the weekly line, a recipe from text). */
const FAST_MODEL = 'claude-haiku-5-5';
/** Reading photos (receipts, a cookbook page), where accuracy matters more than speed. */
const SHARP_MODEL = 'claude-sonnet-5-5';

/**
 * How each model is asked. Both think before they answer, and the thinking counts towards
 * `max_tokens`: a limit cut to the size of the answer runs out first, and the answer is thrown
 * away. So `maxTokens` below means the answer alone, and `room` is added for the thinking. It's a
 * ceiling, not a target: only what's used is paid for. `effort` keeps the thinking short enough
 * for someone waiting on a form.
 */
const MODELS = {
	fast: { id: FAST_MODEL, effort: 'low', room: 4000 },
	sharp: { id: SHARP_MODEL, effort: 'medium', room: 8000 }
} as const;

/** Photos the API reads. The browser shrinks them to a 1600 px JPEG before upload anyway. */
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export type ContentBlock =
	| { type: 'text'; text: string }
	| { type: 'image'; source: { type: 'base64'; media_type: string; data: string } };

/** A JSON Schema for the answer. Every object needs `additionalProperties: false`. */
type Schema = Record<string, unknown>;

interface Ask {
	/** 'sharp' for photos; 'fast' for everything else. */
	model?: 'fast' | 'sharp';
	system: string;
	content: string | ContentBlock[];
	schema: Schema;
	/** The longest answer expected, not counting any thinking (MODELS adds room for that). */
	maxTokens?: number;
	timeoutMs?: number;
}

/**
 * A cap on AI calls per person, so one account (or a script using it) can't run up the bill:
 * AI_PER_MINUTE a minute each. Deployed, Cloudflare's rate limiter counts (the AI_LIMITER
 * binding in wrangler.jsonc, keyed by the person's id); anywhere without it (dev, preview) a
 * simple count in memory stands in. Over the cap, the helper fails like any other hiccup: the
 * form stays empty with the usual "enter it manually" line.
 */
export const AI_PER_MINUTE = 10;
const recentCalls = new Map<string, number[]>();

export async function aiAllowed(): Promise<boolean> {
	let event;
	try {
		event = getRequestEvent();
	} catch {
		return true; // Not inside a request (a test): nothing to count against.
	}
	const who = event.locals.user?.id ?? event.getClientAddress();
	const limiter = aiLimiter();
	if (limiter) {
		try {
			return (await limiter.limit({ key: who })).success;
		} catch {
			return true; // The limiter itself failing shouldn't take the helpers down.
		}
	}
	const now = Date.now();
	const calls = (recentCalls.get(who) ?? []).filter((at) => now - at < 60_000);
	if (calls.length >= AI_PER_MINUTE) return false;
	recentCalls.set(who, [...calls, now]);
	return true;
}

interface Block {
	type: string;
	text?: string;
	citations?: { url?: string }[];
	content?: { url?: string }[] | unknown;
}

interface Message {
	stop_reason?: string;
	content?: Block[];
}

/** One request to Claude. Null, with the reason in the log, if it isn't answered. */
async function callClaude(
	model: keyof typeof MODELS,
	{ maxTokens, format, ...body }: Record<string, unknown> & { maxTokens: number; format?: unknown },
	signal: AbortSignal
): Promise<Message | null> {
	const base = (ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, '');
	const { id, effort, room } = MODELS[model];
	const response = await fetch(`${base}/v1/messages`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'x-api-key': ANTHROPIC_API_KEY!,
			'anthropic-version': '2023-06-01'
		},
		body: JSON.stringify({
			model: id,
			max_tokens: maxTokens + room,
			...body,
			output_config: { effort, ...(format ? { format } : {}) }
		}),
		signal
	});
	if (!response.ok) {
		// The body says why (bad key, overloaded, too large); it never includes the key.
		console.error('[ai] request failed', response.status, (await response.text()).slice(0, 300));
		return null;
	}
	return (await response.json()) as Message;
}

/** Whether this person may ask right now: a key is set, and they're under the limit. */
async function mayAsk(): Promise<boolean> {
	if (!ANTHROPIC_API_KEY) return false;
	if (await aiAllowed()) return true;
	console.warn('[ai] skipped: over the per-person limit');
	return false;
}

/**
 * Asks Claude for an answer shaped like `schema`. Returns the parsed answer, or null if anything
 * at all goes wrong: the caller falls back to the empty form.
 */
export async function askForJson<T>({
	model = 'fast',
	system,
	content,
	schema,
	maxTokens = 1500,
	timeoutMs = 25_000
}: Ask): Promise<T | null> {
	if (!(await mayAsk())) return null;
	try {
		const message = await callClaude(
			model,
			{
				maxTokens,
				system,
				messages: [{ role: 'user', content }],
				format: { type: 'json_schema', schema }
			},
			stopWhen(timeoutMs)
		);
		if (!message) return null;
		if (message.stop_reason !== 'end_turn') {
			console.error('[ai] stopped early:', message.stop_reason);
			return null;
		}
		const text = message.content?.find((block) => block.type === 'text')?.text;
		return text ? (JSON.parse(text) as T) : null;
	} catch (problem) {
		console.error('[ai] no answer:', problem instanceof Error ? problem.message : problem);
		return null;
	}
}

/**
 * Gives up after `timeoutMs`, or as soon as the person stops waiting (the helper's "I'll do it
 * myself" drops the request), so nobody pays for an answer no one will see.
 */
function stopWhen(timeoutMs: number): AbortSignal {
	const timeout = AbortSignal.timeout(timeoutMs);
	try {
		return AbortSignal.any([timeout, getRequestEvent().request.signal]);
	} catch {
		return timeout; // Outside a request, or no AbortSignal.any.
	}
}

/** A photo from a form, ready to send; null if it's missing, not a photo, or too big. */
export async function imageBlock(file: FormDataEntryValue | null): Promise<ContentBlock | null> {
	if (!(file instanceof File) || file.size === 0) return null;
	if (!IMAGE_TYPES.has(file.type) || file.size > IMAGE_MAX_BYTES) return null;

	const bytes = new Uint8Array(await file.arrayBuffer());
	let binary = '';
	// In slices, so a large photo doesn't overflow the argument list.
	for (let i = 0; i < bytes.length; i += 0x8000)
		binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return { type: 'image', source: { type: 'base64', media_type: file.type, data: btoa(binary) } };
}

/** A text block, for mixing with a photo. */
export const textBlock = (text: string): ContentBlock => ({ type: 'text', text });

/** "Thursday 19 November 2026 (2026-11-19)": so "next Tuesday" lands on the right day. */
export function todayForPrompt(todayISO: string) {
	const day = new Date(`${todayISO}T12:00:00Z`).toLocaleDateString('en-AU', {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
	return `${day} (${todayISO})`;
}

interface SearchAsk {
	system: string;
	content: string;
	/** At most this many searches ($10 a thousand on the Claude API, so few). */
	maxUses?: number;
	/** Where the person roughly is, so "The Oyster Room" means the one near home. */
	near?: { city?: string; region?: string; country?: string; timezone?: string };
	maxTokens?: number;
	timeoutMs?: number;
}

/**
 * Asks Claude with web search on (the basic tool, web_search_20250305: no extra setup), and
 * returns its last text block and the pages it cited, so whatever's shown can say where it
 * came from. Null if anything goes wrong. A long search can pause (`pause_turn`); the paused
 * answer is sent back to carry on, twice at most.
 */
export async function askWithSearch({
	system,
	content,
	maxUses = 3,
	near,
	maxTokens = 2000,
	timeoutMs = 40_000
}: SearchAsk): Promise<{ text: string; sources: string[] } | null> {
	if (!(await mayAsk())) return null;
	const tool = {
		type: 'web_search_20250305',
		name: 'web_search',
		max_uses: maxUses,
		...(near ? { user_location: { type: 'approximate', ...near } } : {})
	};
	const messages: { role: 'user' | 'assistant'; content: string | Block[] }[] = [
		{ role: 'user', content }
	];
	const signal = stopWhen(timeoutMs);
	try {
		for (let round = 0; round < 3; round++) {
			const message = await callClaude(
				'fast',
				{ maxTokens, system, messages, tools: [tool] },
				signal
			);
			if (!message) return null;
			const blocks = message.content ?? [];
			if (message.stop_reason === 'pause_turn') {
				messages.push({ role: 'assistant', content: blocks });
				continue;
			}
			if (message.stop_reason !== 'end_turn') {
				console.error('[ai] search stopped early:', message.stop_reason);
				return null;
			}
			const texts = blocks.filter((block) => block.type === 'text' && block.text);
			const sources = [
				...new Set(
					texts.flatMap((block) =>
						(block.citations ?? []).map((cite) => cite.url ?? '').filter(Boolean)
					)
				)
			];
			const text = texts.map((block) => block.text).join('');
			return text ? { text, sources } : null;
		}
		return null;
	} catch (problem) {
		console.error('[ai] search, no answer:', problem instanceof Error ? problem.message : problem);
		return null;
	}
}

/** The JSON object at the end of a written answer ("…so here it is: {…}"), or null. */
export function jsonIn<T>(text: string): T | null {
	const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
	const candidate = fenced ?? text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
	if (!candidate.trim().startsWith('{')) return null;
	try {
		return JSON.parse(candidate) as T;
	} catch {
		return null;
	}
}
