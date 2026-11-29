import { error, isHttpError } from '@sveltejs/kit';
import * as devalue from 'devalue';
import { isDataKey, type DataKey } from '#lib/data/domains.js';
import { readData } from '#lib/data/readers.server.js';
import type { RequestHandler } from './$types';

/** The most pieces one request may ask for. */
const MOST = 24;

/**
 * Pieces of data by key (src/lib/data/domains.ts): /data?d=tasks:week,scores,money:groups. One
 * request, one sign-in check, the readers in parallel (sharing what they have in common). Each
 * piece answers on its own: one that fails comes back as { failed: status } and the rest still
 * arrive. Sent with devalue, so dates and Maps survive the trip.
 */
export const GET: RequestHandler = async (event) => {
	const keys = [...new Set((event.url.searchParams.get('d') ?? '').split(',').filter(Boolean))];
	if (!keys.length || keys.length > MOST || !keys.every(isDataKey)) error(400, 'Unknown data');
	const settled = await Promise.allSettled(keys.map((key) => readData(event, key as DataKey)));
	const out: Record<string, unknown> = {};
	keys.forEach((key, index) => {
		const result = settled[index];
		if (result.status === 'fulfilled') out[key] = { value: result.value };
		else {
			const status = isHttpError(result.reason) ? result.reason.status : 500;
			if (status >= 500) console.error(`[data] ${key}:`, result.reason);
			out[key] = { failed: status };
		}
	});
	return new Response(devalue.stringify(out), {
		headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' }
	});
};
