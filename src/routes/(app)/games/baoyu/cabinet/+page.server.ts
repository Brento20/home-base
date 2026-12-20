import { treasureCards } from '#lib/features/mahjong/cabinet.server.js';
import { mahjongStatus, myCollection } from '#lib/features/mahjong/mahjong.server.js';
import type { PageServerLoad } from './$types';

/**
 * The Jade Cabinet: your 42 slots. Names only for treasures you've collected and turned over;
 * one drawn but still face down is just "waiting", and the rest stay closed. The day's status
 * says what to offer next (play, resume, turn the tile, or when the next game opens).
 */
export const _read = (async ({ locals }) => {
	const [status, collection] = await Promise.all([mahjongStatus(locals), myCollection(locals)]);
	const found = collection.filter((award) => award.kind === 'new');
	const seen = found.filter((award) => award.revealedAt);
	return {
		status,
		collected: new Set(found.map((award) => award.tileId)).size,
		cards: await treasureCards(seen.map((award) => award.tileId)),
		waiting: found.filter((award) => !award.revealedAt).map((award) => award.tileId)
	};
}) satisfies PageServerLoad;
