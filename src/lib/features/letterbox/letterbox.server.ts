import { error } from '@sveltejs/kit';
import { getHousehold, myId } from '#lib/features/household/household.server.js';
import { listFriends } from '#lib/features/friends/friends.server.js';
import { sendPostcard, takeBack } from '#lib/features/friends/postcards.server.js';
import { adminClient, adminReady } from '#lib/server/admin.server.js';
import { aiConfigured, askForJson } from '#lib/server/ai.js';
import { dbError } from '#lib/server/db.js';
import { sampleFriends, sampleLetterbox, sampleSentPostcards } from '#lib/server/sample-data.js';
import {
	HINT_AFTER,
	TRIES,
	hintPosition,
	inWordList,
	markGuess,
	puzzleDay,
	streaks,
	wordAt,
	type DayResult,
	type Hint,
	type Mark,
	type Play
} from './game.js';
import type { Friend } from '#lib/types.js';
import type { LetterboxCardData, PlayerToday } from './types.js';
import { ANSWERS, GUESSES } from './words.server.js';

/**
 * Letterbox on the server: the day's word (set just after 2am Sydney time by the scheduled job,
 * or by the first person to open the game if the job hasn't run yet), guesses checked against it,
 * hints, sharing, challenge postcards and the numbers for the stats.
 *
 * The word and everyone's plays go through the secret-key client (adminClient), because no phone
 * may read the word and no phone may write its own score. Every write here is for the signed-in
 * person alone (myId), and what friends see is filtered here: that someone played, and their
 * grid and score only once they've shared.
 */

interface DayRow {
	day: string;
	number: number;
	word: string;
	clue: string | null;
}

interface PlayRow {
	profile_id: string;
	day: string;
	guesses: string[];
	marks: string[];
	solved: boolean;
	finished_at: string | null;
	hint: Hint | null;
	revealed: number | null;
	shared_at: string | null;
}

/** Letterbox works here: sample mode, or the server has its secret key. */
export const letterboxReady = (locals: App.Locals) => !locals.supabase || adminReady();

// The day's word -------------------------------------------------------------------------------

/** Sample mode: a word a day from the answers, the same all day, numbered from 1 December. */
function sampleDay(day: string): DayRow {
	const known = sampleLetterbox.days.get(day);
	if (known) return known;
	const number = Math.round((Date.parse(day) - Date.parse('2026-11-30')) / 86_400_000);
	let hash = 0;
	for (const char of day) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	const row = {
		day,
		number,
		word: wordAt(ANSWERS, hash % (ANSWERS.length / 5)),
		clue: 'A spot of fun on a sample day'
	};
	sampleLetterbox.days.set(day, row);
	return row;
}

/** A random answer that hasn't been a day's word yet (any, once they've all been used). */
function pickWord(used: Set<string>): string {
	const count = ANSWERS.length / 5;
	const random = new Uint32Array(1);
	for (let tries = 0; tries < 50; tries++) {
		crypto.getRandomValues(random);
		const word = wordAt(ANSWERS, random[0] % count);
		if (!used.has(word)) return word;
	}
	const fresh = Array.from({ length: count }, (_, index) => wordAt(ANSWERS, index)).filter(
		(word) => !used.has(word)
	);
	crypto.getRandomValues(random);
	return fresh.length ? fresh[random[0] % fresh.length] : wordAt(ANSWERS, random[0] % count);
}

/** The day's word, setting it if nobody has yet (the job usually has). */
async function dayFor(day: string, locals?: App.Locals): Promise<DayRow> {
	if (locals && !locals.supabase) return sampleDay(day);
	const admin = adminClient();
	const { data, error: readError } = await admin
		.from('letterbox_days')
		.select('day, number, word, clue')
		.eq('day', day)
		.maybeSingle();
	if (readError) dbError(readError);
	if (data) return data as DayRow;

	const { data: before, error: usedError } = await admin
		.from('letterbox_days')
		.select('word, number')
		.order('number', { ascending: false })
		.limit(5000);
	if (usedError) dbError(usedError);
	const rows = (before ?? []) as { word: string; number: number }[];
	const word = pickWord(new Set(rows.map((row) => row.word)));
	// Two at once (the job and a player): the first wins, the other reads what it wrote.
	const { error: insertError } = await admin
		.from('letterbox_days')
		.insert({ day, number: (rows[0]?.number ?? 0) + 1, word });
	if (insertError && insertError.code !== '23505') dbError(insertError);
	const { data: set } = await admin
		.from('letterbox_days')
		.select('day, number, word, clue')
		.eq('day', day)
		.single();
	return set as DayRow;
}

/** A short clue for the hint, from Claude; null when it can't write one that doesn't give it away. */
async function writeClue(word: string): Promise<string | null> {
	if (!aiConfigured) return null;
	const answer = await askForJson<{ clue: string }>({
		system: `You write the hint for a daily five-letter word game, like a cryptic-free crossword clue. Australian English.
- 2 to 8 words, fair and specific enough to help someone stuck after two guesses.
- Never use the word itself, its root, or a word that contains it.
- Rude words are part of the game: give them a cheeky, clear clue, not a lecture.`,
		content: `The word: ${word.toUpperCase()}`,
		schema: {
			type: 'object',
			additionalProperties: false,
			required: ['clue'],
			properties: { clue: { type: 'string' } }
		},
		maxTokens: 100,
		timeoutMs: 15_000
	});
	const clue = answer?.clue?.replace(/\s+/g, ' ').trim().slice(0, 120) ?? '';
	if (!clue || clue.toLowerCase().includes(word.slice(0, 4))) return null;
	return clue;
}

/** The day's clue, written (and kept) the first time it's needed if the job didn't. */
async function clueFor(row: DayRow, locals: App.Locals): Promise<string | null> {
	if (row.clue || !locals.supabase) return row.clue;
	const clue = await writeClue(row.word);
	if (clue) await adminClient().from('letterbox_days').update({ clue }).eq('day', row.day);
	return clue;
}

/**
 * The scheduled job (letterbox-roll, every few minutes): makes sure today's word is set, with its
 * clue. Past 2am Sydney time that's a new word; the rest of the day it finds it already there.
 */
export async function rollLetterbox(now = new Date()) {
	const row = await dayFor(puzzleDay(now));
	let clue = Boolean(row.clue);
	if (!clue) {
		const written = await writeClue(row.word);
		if (written) {
			await adminClient().from('letterbox_days').update({ clue: written }).eq('day', row.day);
			clue = true;
		}
	}
	return { day: row.day, number: row.number, clue };
}

// Your play ------------------------------------------------------------------------------------

const toPlay = (number: number, row: PlayRow | null, word: string | null): Play => ({
	number,
	guesses: row?.guesses ?? [],
	marks: row?.marks ?? [],
	solved: row?.solved ?? false,
	finished: Boolean(row?.finished_at),
	hint: row?.hint ?? null,
	revealed:
		row?.revealed !== null && row?.revealed !== undefined && word
			? { position: row.revealed, letter: word[row.revealed] }
			: null,
	shared: Boolean(row?.shared_at)
});

async function readPlay(locals: App.Locals, day: string): Promise<PlayRow | null> {
	const me = myId(locals);
	if (!locals.supabase) return sampleLetterbox.plays.get(`${me}:${day}`) ?? null;
	const { data, error: readError } = await adminClient()
		.from('letterbox_plays')
		.select('profile_id, day, guesses, marks, solved, finished_at, hint, revealed, shared_at')
		.eq('profile_id', me)
		.eq('day', day)
		.maybeSingle();
	if (readError) dbError(readError);
	return (data as PlayRow | null) ?? null;
}

async function writePlay(locals: App.Locals, row: PlayRow) {
	if (!locals.supabase) {
		sampleLetterbox.plays.set(`${row.profile_id}:${row.day}`, row);
		return;
	}
	const { error: writeError } = await adminClient()
		.from('letterbox_plays')
		.upsert(row, { onConflict: 'profile_id,day' });
	if (writeError) dbError(writeError);
}

const blankPlay = (locals: App.Locals, day: string): PlayRow => ({
	profile_id: myId(locals),
	day,
	guesses: [],
	marks: [],
	solved: false,
	finished_at: null,
	hint: null,
	revealed: null,
	shared_at: null
});

/** Today's game as you left it. The answer comes with it once it's over, and the clue once taken. */
export async function getGame(locals: App.Locals) {
	if (!letterboxReady(locals)) error(404, 'Letterbox isn’t set up here yet.');
	const today = await dayFor(puzzleDay(), locals);
	const [row, results] = await Promise.all([readPlay(locals, today.day), myResults(locals)]);
	const play = toPlay(today.number, row, today.word);
	return {
		day: today.day,
		play,
		answer: play.finished ? today.word : null,
		clue: play.hint === 'clue' ? await clueFor(today, locals) : null,
		streak: streaks(results, today.day).current
	};
}

export type GuessProblem = 'not-a-word' | 'too-short' | 'over';

/** A guess at today's word: its marks, or why it wasn't counted. */
export async function guess(
	locals: App.Locals,
	typed: string
): Promise<{ problem: GuessProblem } | { play: Play; marks: string; answer: string | null }> {
	const word = typed.trim().toLowerCase();
	if (!/^[a-z]{5}$/.test(word)) return { problem: 'too-short' };
	if (!inWordList(GUESSES, word)) return { problem: 'not-a-word' };
	const today = await dayFor(puzzleDay(), locals);
	const row = (await readPlay(locals, today.day)) ?? blankPlay(locals, today.day);
	if (row.finished_at) return { problem: 'over' };

	const marks = markGuess(word, today.word);
	const solved = marks === 'ccccc';
	const next: PlayRow = {
		...row,
		guesses: [...row.guesses, word],
		marks: [...row.marks, marks],
		solved,
		finished_at: solved || row.guesses.length + 1 >= TRIES ? new Date().toISOString() : null
	};
	await writePlay(locals, next);
	const play = toPlay(today.number, next, today.word);
	return { play, marks, answer: play.finished ? today.word : null };
}

/** A hint, from the third go: a clue, or one letter in its place. One a day. */
export async function takeHint(
	locals: App.Locals,
	kind: Hint
): Promise<{ problem: string } | { play: Play; clue: string | null }> {
	const today = await dayFor(puzzleDay(), locals);
	const row = await readPlay(locals, today.day);
	if (!row || row.guesses.length < HINT_AFTER || row.finished_at)
		return { problem: 'Hints open up after two guesses.' };
	if (row.hint) return { problem: 'That’s today’s hint used.' };

	if (kind === 'clue') {
		const clue = await clueFor(today, locals);
		if (!clue) return { problem: 'No clue today. A letter will help, though.' };
		const next = { ...row, hint: 'clue' as const };
		await writePlay(locals, next);
		return { play: toPlay(today.number, next, today.word), clue };
	}
	const position = hintPosition(today.word, row.guesses, row.marks);
	if (position === null) return { problem: 'You’ve every letter in its place already.' };
	const next = { ...row, hint: 'letter' as const, revealed: position };
	await writePlay(locals, next);
	return { play: toPlay(today.number, next, today.word), clue: null };
}

/** Shows (or hides) today's grid and score to friends and your home. */
export async function shareResult(locals: App.Locals, shared: boolean) {
	const today = await dayFor(puzzleDay(), locals);
	const row = await readPlay(locals, today.day);
	if (!row?.finished_at) return;
	await writePlay(locals, { ...row, shared_at: shared ? new Date().toISOString() : null });
}

// Friends and your home ------------------------------------------------------------------------

/** Who's played today: everyone you live with and your friends, scores only where shared. */
export async function playersToday(
	locals: App.Locals,
	known: Promise<Friend[]> = listFriends(locals)
): Promise<PlayerToday[]> {
	const me = myId(locals);
	const [{ household }, friends] = await Promise.all([getHousehold(locals), known]);
	const people = [
		...household.members
			.filter((member) => member.id !== me)
			.map((member) => ({
				id: member.id,
				name: member.displayName,
				initials: member.initials,
				colour: member.accentColour,
				atHome: true,
				reachable: false
			})),
		...friends.map((friend) => ({
			id: friend.id,
			name: friend.name,
			initials: friend.initials,
			colour: friend.colour,
			atHome: false,
			reachable: Boolean(friend.homeName)
		}))
	];
	const day = puzzleDay();
	let rows: PlayRow[];
	if (!locals.supabase) {
		rows = people.flatMap((person) => sampleLetterbox.plays.get(`${person.id}:${day}`) ?? []);
	} else if (people.length) {
		const { data, error: readError } = await adminClient()
			.from('letterbox_plays')
			.select('profile_id, day, guesses, marks, solved, finished_at, hint, revealed, shared_at')
			.eq('day', day)
			.in(
				'profile_id',
				people.map((person) => person.id)
			);
		if (readError) dbError(readError);
		rows = (data ?? []) as PlayRow[];
	} else rows = [];

	const byPerson = new Map(rows.map((row) => [row.profile_id, row]));
	return people
		.map((person) => {
			const row = byPerson.get(person.id);
			return {
				...person,
				played: Boolean(row?.guesses.length),
				finished: Boolean(row?.finished_at),
				result:
					row?.finished_at && row.shared_at
						? { marks: row.marks, solved: row.solved, hint: Boolean(row.hint) }
						: null,
				finishedAt: row?.finished_at ?? null
			};
		})
		.sort(
			(a, b) =>
				Number(Boolean(b.result)) - Number(Boolean(a.result)) ||
				Number(b.finished) - Number(a.finished) ||
				(a.finishedAt ?? '').localeCompare(b.finishedAt ?? '') ||
				a.name.localeCompare(b.name)
		);
}

/** Sends a friend your result as a postcard (which shares it): the line is yours. */
export async function sendChallenge(
	locals: App.Locals,
	friendId: string,
	line: string
): Promise<{ message: string | null }> {
	const today = await dayFor(puzzleDay(), locals);
	const row = await readPlay(locals, today.day);
	if (!row?.finished_at) return { message: 'Finish today’s word first.' };
	const body = line.replace(/\s+/g, ' ').trim().slice(0, 200) || 'Your turn.';
	const game = {
		number: today.number,
		day: today.day,
		marks: row.marks,
		solved: row.solved,
		hint: Boolean(row.hint)
	};

	if (!locals.supabase) {
		const friend = sampleFriends.find((each) => each.id === friendId);
		if (!friend) return { message: 'You can only challenge friends.' };
		const result = await sendPostcard(locals, friendId, { body, photo: null });
		if (result.message) return result;
		const sent = sampleSentPostcards.at(-1);
		if (sent?.postcard) sent.postcard.letterbox = { ...game, mine: null };
		await writePlay(locals, { ...row, shared_at: row.shared_at ?? new Date().toISOString() });
		return { message: null };
	}

	const result = await sendPostcard(locals, friendId, { body, photo: null });
	if (result.message || !result.id) return { message: result.message };
	// The result goes on from the server's copy of your play, so it can't be made up.
	const { error: stampError } = await adminClient()
		.from('postcards')
		.update({ letterbox: game })
		.eq('id', result.id)
		.eq('from_profile', myId(locals));
	if (stampError) {
		console.error('[letterbox] stamp', stampError.code);
		return takeBack(locals, result.id);
	}
	await writePlay(locals, { ...row, shared_at: row.shared_at ?? new Date().toISOString() });
	return { message: null };
}

// Your numbers ---------------------------------------------------------------------------------

async function myResults(locals: App.Locals): Promise<(DayResult & { marks: string[] })[]> {
	const me = myId(locals);
	let rows: PlayRow[];
	if (!locals.supabase) {
		rows = [...sampleLetterbox.plays.values()].filter((row) => row.profile_id === me);
	} else {
		const { data, error: readError } = await adminClient()
			.from('letterbox_plays')
			.select('profile_id, day, guesses, marks, solved, finished_at, hint, revealed, shared_at')
			.eq('profile_id', me)
			.not('finished_at', 'is', null)
			.order('day', { ascending: false })
			.limit(400);
		if (readError) dbError(readError);
		rows = (data ?? []) as PlayRow[];
	}
	return rows
		.filter((row) => row.finished_at)
		.map((row) => ({
			day: row.day,
			solved: row.solved,
			tries: row.guesses.length,
			marks: row.marks
		}));
}

/** All your own plays, for Download my data; null if they can't be read (it says so in the file). */
export async function myLetterboxPlays(locals: App.Locals): Promise<unknown[] | null> {
	if (!locals.supabase || !adminReady()) return null;
	const { data, error: readError } = await adminClient()
		.from('letterbox_plays')
		.select('day, guesses, marks, solved, finished_at, hint, revealed, shared_at')
		.eq('profile_id', myId(locals))
		.order('day', { ascending: false })
		.limit(1000);
	if (readError) console.error('[letterbox] export', readError.code);
	return readError ? null : (data ?? []);
}

/** The stats page: how many played and solved, days in a row, tries, and this week. */
export async function letterboxStats(locals: App.Locals) {
	const results = await myResults(locals);
	const today = puzzleDay();
	const { current, longest } = streaks(results, today);
	const solved = results.filter((result) => result.solved).length;
	const byDay = new Map(results.map((result) => [result.day, result]));
	const week = Array.from({ length: 7 }, (_, index) => {
		const date = new Date(`${today}T12:00:00Z`);
		date.setUTCDate(date.getUTCDate() - (6 - index));
		const day = date.toISOString().slice(0, 10);
		const result = byDay.get(day);
		return {
			day,
			weekday: date.toLocaleDateString('en-AU', { weekday: 'short', timeZone: 'UTC' }),
			score: result ? (result.solved ? String(result.tries) : 'X') : null,
			today: day === today
		};
	});
	const tries = Array(TRIES).fill(0) as number[];
	for (const result of results) if (result.solved) tries[result.tries - 1] += 1;
	return {
		played: results.length,
		solvedPercent: results.length ? Math.round((solved / results.length) * 100) : 0,
		current,
		longest,
		tries,
		todayTries: byDay.get(today)?.solved ? byDay.get(today)!.tries : null,
		week
	};
}

export async function letterboxCard(
	locals: App.Locals,
	friends?: Promise<Friend[]>
): Promise<LetterboxCardData | null> {
	if (!letterboxReady(locals)) return null;
	// All at once: Today waits for this, so it's no more trips in a row than it has to be.
	const day = puzzleDay();
	const [today, row, players, results] = await Promise.all([
		dayFor(day, locals),
		readPlay(locals, day),
		playersToday(locals, friends),
		myResults(locals)
	]);
	const played = players.filter((player) => player.played);
	const state = row?.finished_at
		? row.solved
			? 'won'
			: 'lost'
		: row?.guesses.length
			? 'playing'
			: 'new';
	return {
		number: today.number,
		state,
		tries: row?.guesses.length ?? 0,
		marks: row?.finished_at ? row.marks : [],
		hint: Boolean(row?.hint),
		streak: streaks(results, today.day).current,
		faces: played.slice(0, 3).map(({ initials, colour }) => ({ initials, colour })),
		played: played.length,
		day: today.day
	};
}

/** Your own plays of postcards' days, for the head to head on a challenge postcard. */
export async function myPlaysOn(
	locals: App.Locals,
	days: string[]
): Promise<Map<string, { marks: string[]; solved: boolean; hint: boolean; finished: boolean }>> {
	const unique = [...new Set(days)];
	if (!unique.length || !letterboxReady(locals)) return new Map();
	let rows: PlayRow[];
	if (!locals.supabase) {
		rows = unique.flatMap((day) => sampleLetterbox.plays.get(`${myId(locals)}:${day}`) ?? []);
	} else {
		// Your own rows: your session can read these itself.
		const { data } = await locals.supabase
			.from('letterbox_plays')
			.select('profile_id, day, guesses, marks, solved, finished_at, hint, revealed, shared_at')
			.in('day', unique);
		rows = (data ?? []) as PlayRow[];
	}
	return new Map(
		rows.map((row) => [
			row.day,
			{
				marks: row.marks,
				solved: row.solved,
				hint: Boolean(row.hint),
				finished: Boolean(row.finished_at)
			}
		])
	);
}

export type { LetterboxCardData, Mark, PlayerToday };
