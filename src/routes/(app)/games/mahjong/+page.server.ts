import { treasureCards } from '#lib/features/mahjong/cabinet.server.js';
import { mahjongStatus, myCollection } from '#lib/features/mahjong/mahjong.server.js';
import type { PageServerLoad } from './$types';

/**
 * Mahjong: today's game as it stands (or yesterday's, still on the table after 2am), any treasure
 * waiting to be turned over, and the names of the tiles you own (never of ones you don't, nor any
 * story: those open in the reader). Opening the page writes nothing; the game starts on the
 * server at the first touch (play/+server.ts).
 */
export const _read = (async ({ locals }) => {
	const [status, collection] = await Promise.all([mahjongStatus(locals), myCollection(locals)]);
	const owned = [...new Set(collection.filter((a) => a.kind === 'new').map((a) => a.tileId))];
	const shown = [status.award, ...status.unseen].flatMap((award) => (award ? [award.tileId] : []));
	return {
		status,
		owned,
		cards: await treasureCards(new Set([...owned, ...shown]))
	};
}) satisfies PageServerLoad;
