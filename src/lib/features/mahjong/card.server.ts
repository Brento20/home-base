/**
 * Baoyu's card on Today: the state of your game, today's treasure once it's turned over, and who
 * you know has played (faces only). Reading it never starts a game.
 */

import { listFriends } from '#lib/features/friends/friends.server.js';
import { getHousehold, myId } from '#lib/features/household/household.server.js';
import type { Friend } from '#lib/types.js';
import { baoyuState, type BaoyuCardData } from './card.js';
import { cabinetEntry } from './cabinet.server.js';
import { mahjongStatus, playersToday } from './mahjong.server.js';

export async function baoyuCard(
	locals: App.Locals,
	known: Promise<Friend[]> = listFriends(locals)
): Promise<BaoyuCardData> {
	const me = myId(locals);
	const [status, players, { household }, friends] = await Promise.all([
		mahjongStatus(locals),
		playersToday(locals),
		getHousehold(locals),
		known
	]);
	const state = baoyuState(status);
	const table =
		status.session?.status === 'playing'
			? { session: status.session, older: false }
			: status.olderSession
				? { session: status.olderSession, older: true }
				: null;
	const entry =
		state === 'revealed' && status.award ? await cabinetEntry(status.award.tileId) : null;

	const people = new Map<string, { initials: string; colour: string }>([
		...household.members
			.filter((member) => member.id !== me)
			.map(
				(member) => [member.id, { initials: member.initials, colour: member.accentColour }] as const
			),
		...friends.map(
			(friend) => [friend.id, { initials: friend.initials, colour: friend.colour }] as const
		)
	]);
	const played = players.flatMap((player) => people.get(player.id) ?? []);

	return {
		state,
		game:
			state === 'playing' && table
				? {
						id: table.session.id,
						round: table.session.round,
						flips: table.session.flips,
						older: table.older
					}
				: null,
		treasure:
			entry && status.award
				? { id: status.award.tileId, english: entry.name.english, kind: status.award.kind }
				: null,
		collected: status.collected,
		nextOpening: status.nextOpening,
		now: status.now,
		zone: status.zone,
		faces: played.slice(0, 3),
		played: played.length
	};
}
