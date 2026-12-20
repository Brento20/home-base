import { error, json } from '@sveltejs/kit';
import { isUuid } from '#lib/server/db.js';
import { treasureCards } from '#lib/features/mahjong/cabinet.server.js';
import {
	completeMahjong,
	retireMahjong,
	revealMahjong,
	saveMahjong,
	startMahjong
} from '#lib/features/mahjong/mahjong.server.js';
import { sendChallenge } from '#lib/features/mahjong/challenge.server.js';
import type { RequestHandler } from './$types';

/**
 * The game's moves, as the player: start today's game (at the first touch), save the table,
 * finish (which draws the treasure, once), turn the treasure over, put an old board away.
 * The rules are all in the database; this only checks the shape of what the phone sent.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body || typeof body.op !== 'string') error(400, 'That move didn’t make sense');
	const game = typeof body.game === 'string' && isUuid(body.game) ? body.game : null;
	const count = (value: unknown, max: number) =>
		Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max
			? (value as number)
			: null;
	if (body.op === 'start') return json({ session: await startMahjong(locals) });
	if (body.op === 'challenge') {
		const friend = typeof body.friend === 'string' && isUuid(body.friend) ? body.friend : null;
		const line = typeof body.line === 'string' ? body.line : '';
		if (!friend && locals.supabase) error(400, 'Who to?');
		const { message } = await sendChallenge(locals, String(body.friend ?? ''), line);
		if (message) error(400, message);
		return json({ sent: true });
	}
	if (!game) error(400, 'Which game?');
	switch (body.op) {
		case 'save': {
			const round = count(body.round, 3);
			const flips = count(body.flips, 100_000);
			if (!round || flips === null) error(400, 'That move didn’t make sense');
			await saveMahjong(locals, game, round, flips, body.board ?? null);
			return json({ ok: true });
		}
		case 'complete': {
			const flips = count(body.flips, 100_000);
			if (flips === null) error(400, 'That move didn’t make sense');
			const award = await completeMahjong(locals, game, flips);
			const cards = await treasureCards([award.tileId]);
			return json({ award, card: cards[award.tileId] });
		}
		case 'reveal':
			await revealMahjong(locals, game);
			return json({ ok: true });
		case 'retire':
			await retireMahjong(locals, game);
			return json({ ok: true });
	}
	error(400, 'That move didn’t make sense');
};
