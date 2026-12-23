/**
 * A Baoyu challenge: an ordinary postcard to a friend, with your day on it (today's tile, once
 * turned over, and the flips it took). The database puts the day on from your own game, so it
 * can't be made up; it says no before anything's sent if today's tile isn't turned over yet.
 */

import { sendPostcard, takeBack } from '#lib/features/friends/postcards.server.js';
import { sampleSentPostcards } from '#lib/server/sample-data.js';
import { treasureCards } from './cabinet.server.js';
import { mahjongStatus, stampPostcard } from './mahjong.server.js';

export async function sendChallenge(
	locals: App.Locals,
	friendId: string,
	line: string
): Promise<{ message: string | null }> {
	const status = await mahjongStatus(locals);
	const award = status.award;
	if (!award?.revealedAt || !status.session) return { message: 'Turn over today’s tile first.' };
	const body = line.replace(/\s+/g, ' ').trim().slice(0, 200) || 'Your turn.';

	const result = await sendPostcard(locals, friendId, { body, photo: null });
	if (result.message || !result.id) return { message: result.message ?? 'That didn’t send.' };

	if (!locals.supabase) {
		const sent = sampleSentPostcards.at(-1);
		const card = (await treasureCards([award.tileId]))[award.tileId];
		if (sent?.postcard)
			sent.postcard.baoyu = {
				gameDate: award.gameDate,
				tileId: award.tileId,
				english: card?.english ?? '',
				chinese: card?.chinese ?? '',
				kind: award.kind,
				flips: status.session.flips,
				mine: null
			};
		return { message: null };
	}
	try {
		await stampPostcard(locals, result.id);
	} catch (problem) {
		console.error('[baoyu] stamp', problem);
		return takeBack(locals, result.id);
	}
	return { message: null };
}
