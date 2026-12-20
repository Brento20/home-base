import { treasureCards } from '#lib/features/mahjong/cabinet.server.js';
import { listFriends } from '#lib/features/friends/friends.server.js';
import { mahjongStatus, myCollection, playersToday } from '#lib/features/mahjong/mahjong.server.js';
import type { PageServerLoad } from './$types';

/**
 * Mahjong: today's game as it stands (or yesterday's, still on the table after 2am), any treasure
 * waiting to be turned over, and the names of the tiles you own (never of ones you don't, nor any
 * story: those open in the reader), and friends a challenge postcard can reach. Opening the page writes nothing; the game starts on the
 * server at the first touch (play/+server.ts).
 */
export const _read = (async ({ locals }) => {
	const [status, collection, friends, players] = await Promise.all([
		mahjongStatus(locals),
		myCollection(locals),
		listFriends(locals),
		playersToday(locals)
	]);
	const played = new Set(players.map((player) => player.id));
	const owned = [...new Set(collection.filter((a) => a.kind === 'new').map((a) => a.tileId))];
	const shown = [status.award, ...status.unseen].flatMap((award) => (award ? [award.tileId] : []));
	return {
		status,
		owned,
		cards: await treasureCards(new Set([...owned, ...shown])),
		/** Friends a challenge postcard can reach (they're in a home), those yet to play first. */
		friends: friends
			.filter((friend) => friend.homeName)
			.map((friend) => ({
				id: friend.id,
				name: friend.name,
				initials: friend.initials,
				colour: friend.colour,
				played: played.has(friend.id)
			}))
			.sort((a, b) => Number(a.played) - Number(b.played))
	};
}) satisfies PageServerLoad;
