import { error, json } from '@sveltejs/kit';
import {
	finishGo,
	picnicDay,
	pickPlace,
	sendChallenge,
	startAnswer,
	startGo
} from '#lib/features/binchicken/binchicken.server.js';
import { readTally } from '#lib/features/binchicken/phone.js';
import { GO_SECONDS } from '#lib/features/binchicken/picnic.js';
import { isPlace } from '#lib/features/binchicken/places.js';
import { isUuid } from '#lib/server/db.js';
import type { RequestHandler } from './$types';

const NONSENSE = 'That move didn’t make sense';

/**
 * The game's moves, as the player: start a go, say what got to the bin, pick tomorrow's place, or
 * ask how the day stands; or answer a friend's challenge, or send one. The rules are in binchicken.server.ts and the database; this only
 * checks the shape of what the phone sent.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const date = typeof body?.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(body.date) && body.date;
	const place = typeof body?.place === 'string' && isPlace(body.place) && body.place;
	switch (body?.op) {
		case 'day':
			return json({ day: await picnicDay(locals) });
		case 'start':
			if (!date || !place) error(400, NONSENSE);
			return json({ go: await startGo(locals, date, place) });
		case 'answer':
			if (typeof body.card !== 'string') error(400, NONSENSE);
			return json({ go: await startAnswer(locals, body.card) });
		case 'challenge': {
			if (typeof body.friend !== 'string' || (locals.supabase && !isUuid(body.friend)))
				error(400, 'Who to?');
			const line = typeof body.line === 'string' ? body.line : '';
			const { message } = await sendChallenge(locals, body.friend, line);
			if (message) error(400, message);
			return json({ sent: true });
		}
		case 'pick':
			if (!date || !place) error(400, NONSENSE);
			return json({ day: await pickPlace(locals, date, place) });
		case 'finish': {
			const tally = readTally(body.tally);
			const seconds = Number(body.seconds);
			const known = typeof body.go === 'string' && isUuid(body.go);
			if (!known || !tally || !Number.isInteger(seconds) || seconds < 0 || seconds > GO_SECONDS)
				error(400, NONSENSE);
			return json({ day: await finishGo(locals, String(body.go), tally, seconds) });
		}
	}
	error(400, NONSENSE);
};
