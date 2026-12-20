import { shelf } from '#lib/features/mahjong/cabinet.server.js';
import { mahjongStatus, myCollection } from '#lib/features/mahjong/mahjong.server.js';
import type { PageServerLoad } from './$types';

/**
 * Mahjong: today's game as it stands (or yesterday's, still on the table after 2am), any treasure
 * waiting to be turned over, and the shelf of 42 names for the cabinet. Opening the page writes
 * nothing; the game starts on the server at the first touch (play/+server.ts).
 */
export const _read = (async ({ locals }) => {
	const [status, collection, tiles] = await Promise.all([
		mahjongStatus(locals),
		myCollection(locals),
		shelf()
	]);
	return {
		status,
		owned: [...new Set(collection.filter((a) => a.kind === 'new').map((a) => a.tileId))],
		shelf: tiles
	};
}) satisfies PageServerLoad;
