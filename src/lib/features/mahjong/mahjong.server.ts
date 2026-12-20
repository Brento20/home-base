/**
 * Mahjong on the server: one game a day for each person, new at 2am in their home's time zone,
 * and a jade treasure for finishing it. All the rules live in the database (migration
 * 20261231000000_mahjong.sql): which day a game belongs to, saving, and the draw. Phones call
 * these functions as themselves; no phone can write the tables, pick its own tile or draw twice.
 *
 * Sample mode (no Supabase) keeps games in memory with the same rules, simplified: Sydney time,
 * nobody else in the house.
 */

import { error } from '@sveltejs/kit';
import { myId } from '#lib/features/household/household.server.js';
import { nextWordAt, puzzleDay } from '#lib/features/letterbox/game.js';
import { friendlyMessage } from '#lib/server/db.js';
import { MIN_FLIPS, TILES } from './tiles.js';

export interface MahjongSession {
	id: string;
	gameDate: string;
	status: 'playing' | 'complete' | 'retired';
	round: 1 | 2 | 3;
	flips: number;
	/** The table as the phone left it: tiles, faces turned, pairs found. Cleared once it's over. */
	board: unknown;
	startedAt: string;
	completedAt: string | null;
}

export interface MahjongAward {
	sessionId: string;
	gameDate: string;
	tileId: string;
	/** A tile new to the collection, or (once all 42 are in) a familiar one to look at again. */
	kind: 'new' | 'familiar';
	awardedAt: string;
	/** When it was turned over. Until then it waits, even across 2am. */
	revealedAt: string | null;
}

export interface MahjongStatus {
	now: string;
	zone: string;
	gameDate: string;
	nextOpening: string;
	/** Today's game, if it's been started. */
	session: MahjongSession | null;
	/** Today's treasure, once it's finished. */
	award: MahjongAward | null;
	/** Yesterday's game, still on the table after 2am: it can be finished, for yesterday. */
	olderSession: MahjongSession | null;
	collected: number;
	unseen: MahjongAward[];
}

export type MahjongCompleted = MahjongAward & { flips: number; collected: number };

/** The board a phone may save: anything bigger than this is a mistake, not a table of 12 tiles. */
export const BOARD_LIMIT = 12_000;

interface Problem {
	code?: string;
	message: string;
}

/**
 * The database says no. 'Sign in' (42501) and a game that's over or not yours (P0002, usually a
 * second phone that's behind) are answers, not faults: 409 tells the phone to load the status again.
 */
function refuse(problem: Problem): never {
	if (problem.code === '42501') error(401, problem.message);
	if (problem.code === 'P0002') error(409, problem.message);
	if (problem.code === '22023') error(400, problem.message);
	error(500, friendlyMessage(problem));
}

async function call<T>(locals: App.Locals, name: string, args: Record<string, unknown> = {}) {
	const { data, error: problem } = await locals.supabase!.rpc(name, args);
	if (problem) refuse(problem);
	return data as T;
}

export async function mahjongStatus(locals: App.Locals): Promise<MahjongStatus> {
	if (!locals.supabase) return sample.status(myId(locals));
	return call(locals, 'mahjong_status');
}

/** Today's game, started if it hasn't been. Pressing Play twice (or on two phones) gives one game. */
export async function startMahjong(locals: App.Locals): Promise<MahjongSession> {
	if (!locals.supabase) return sample.start(myId(locals));
	return call(locals, 'mahjong_start');
}

export async function saveMahjong(
	locals: App.Locals,
	game: string,
	round: number,
	flips: number,
	board: unknown
) {
	if (JSON.stringify(board ?? null).length > BOARD_LIMIT)
		error(413, 'That table is too big to save');
	if (!locals.supabase) return sample.save(myId(locals), game, round, flips, board);
	await call(locals, 'mahjong_save', {
		game,
		at_round: round,
		flip_count: flips,
		table_state: board
	});
}

/** Finishes a game and draws its treasure, once. Asking again returns the same treasure. */
export async function completeMahjong(
	locals: App.Locals,
	game: string,
	flips: number
): Promise<MahjongCompleted> {
	if (!locals.supabase) return sample.complete(myId(locals), game, flips);
	return call(locals, 'mahjong_complete', { game, flip_count: flips });
}

export async function revealMahjong(locals: App.Locals, game: string) {
	if (!locals.supabase) return sample.reveal(myId(locals), game);
	await call(locals, 'mahjong_reveal', { game });
}

/** Puts away an unfinished board from an earlier day. Today's game can't be retired. */
export async function retireMahjong(locals: App.Locals, game: string) {
	if (!locals.supabase) return sample.retire(myId(locals), game);
	await call(locals, 'mahjong_retire', { game });
}

/** The tiles someone has collected, newest first, for the cabinet. */
export async function myCollection(locals: App.Locals): Promise<MahjongAward[]> {
	if (!locals.supabase) return sample.collection(myId(locals));
	const { data, error: problem } = await locals.supabase
		.from('mahjong_awards')
		.select('session_id, game_date, tile_id, kind, awarded_at, revealed_at')
		.eq('profile_id', myId(locals))
		.order('awarded_at', { ascending: false });
	if (problem) refuse(problem);
	return (data ?? []).map((row) => ({
		sessionId: row.session_id,
		gameDate: row.game_date,
		tileId: row.tile_id,
		kind: row.kind,
		awardedAt: row.awarded_at,
		revealedAt: row.revealed_at
	}));
}

/**
 * Who of your home and your friends has finished their own day's game (each by their own home's
 * 2am), and when. Never their tiles: those stay theirs.
 */
export async function playersToday(
	locals: App.Locals
): Promise<{ id: string; finishedAt: string }[]> {
	if (!locals.supabase) return sample.players();
	const rows = await call<{ profile_id: string; finished_at: string }[] | null>(
		locals,
		'mahjong_players_today'
	);
	return (rows ?? []).map((row) => ({ id: row.profile_id, finishedAt: row.finished_at }));
}

/** Your own finished games on these days, with their flips (for the head to head on a postcard). */
export async function myGamesOn(locals: App.Locals, days: string[]): Promise<Map<string, number>> {
	const unique = [...new Set(days)];
	if (!unique.length) return new Map();
	if (!locals.supabase) return sample.finishedOn(myId(locals), unique);
	const { data, error: problem } = await locals.supabase
		.from('mahjong_sessions')
		.select('game_date, flips')
		.eq('profile_id', myId(locals))
		.eq('status', 'complete')
		.in('game_date', unique);
	if (problem) refuse(problem);
	return new Map((data ?? []).map((row) => [row.game_date as string, row.flips as number]));
}

/** Puts today's turned-over tile and its flips on a postcard you've just sent (the database's copy). */
export async function stampPostcard(locals: App.Locals, card: string) {
	if (!locals.supabase) return;
	await call(locals, 'mahjong_stamp_postcard', { card });
}

// Sample mode ------------------------------------------------------------------------------------

const sample = (() => {
	const sessions = new Map<string, MahjongSession & { player: string }>();
	const awards = new Map<string, MahjongAward & { player: string }>();
	const zone = 'Australia/Sydney';

	const mine = (player: string, game: string) => {
		const session = sessions.get(game);
		if (!session || session.player !== player) error(409, 'That game isn’t yours');
		return session;
	};
	const strip = <T extends { player: string }>({ player: _, ...rest }: T) => rest;
	const yesterday = (day: string) =>
		new Date(Date.parse(`${day}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
	const collection = (player: string) =>
		[...awards.values()]
			.filter((a) => a.player === player)
			.sort((a, b) => b.awardedAt.localeCompare(a.awardedAt));

	return {
		status(player: string): MahjongStatus {
			const now = new Date();
			const gameDate = puzzleDay(now);
			const find = (day: string) =>
				[...sessions.values()].find((s) => s.player === player && s.gameDate === day);
			const today = find(gameDate);
			const older = find(yesterday(gameDate));
			const mineAwards = collection(player);
			return {
				now: now.toISOString(),
				zone,
				gameDate,
				nextOpening: nextWordAt(now).toISOString(),
				session: today ? strip(today) : null,
				award: today && awards.has(today.id) ? strip(awards.get(today.id)!) : null,
				olderSession: older?.status === 'playing' ? strip(older) : null,
				collected: mineAwards.filter((a) => a.kind === 'new').length,
				unseen: mineAwards
					.filter((a) => !a.revealedAt)
					.reverse()
					.map(strip)
			};
		},
		start(player: string): MahjongSession {
			const gameDate = puzzleDay();
			const found = [...sessions.values()].find(
				(s) => s.player === player && s.gameDate === gameDate
			);
			if (found) return strip(found);
			const session = {
				player,
				id: crypto.randomUUID(),
				gameDate,
				status: 'playing' as const,
				round: 1 as const,
				flips: 0,
				board: null,
				startedAt: new Date().toISOString(),
				completedAt: null
			};
			sessions.set(session.id, session);
			return strip(session);
		},
		save(player: string, game: string, round: number, flips: number, board: unknown) {
			const session = mine(player, game);
			if (session.status !== 'playing' || flips < session.flips)
				error(409, 'That game can’t be saved');
			Object.assign(session, { round, flips, board });
		},
		complete(player: string, game: string, flips: number): MahjongCompleted {
			const session = mine(player, game);
			const have = collection(player);
			const done = () => ({
				...strip(awards.get(game)!),
				flips: session.flips,
				collected: collection(player).filter((a) => a.kind === 'new').length
			});
			if (awards.has(game)) return done();
			if (session.status !== 'playing') error(409, 'That game is over');
			if (flips < MIN_FLIPS) error(400, 'That game isn’t finished');
			const owned = new Set(have.filter((a) => a.kind === 'new').map((a) => a.tileId));
			const fresh = TILES.filter((t) => !owned.has(t.id));
			const lastFamiliar = have.find((a) => a.kind === 'familiar')?.tileId;
			const pool = fresh.length ? fresh : TILES.filter((t) => t.id !== lastFamiliar);
			const tile = pool[Math.floor(Math.random() * pool.length)];
			Object.assign(session, {
				status: 'complete',
				flips: Math.max(session.flips, flips),
				board: null,
				completedAt: new Date().toISOString()
			});
			awards.set(game, {
				player,
				sessionId: game,
				gameDate: session.gameDate,
				tileId: tile.id,
				kind: fresh.length ? 'new' : 'familiar',
				awardedAt: new Date().toISOString(),
				revealedAt: null
			});
			return done();
		},
		reveal(player: string, game: string) {
			mine(player, game);
			const award = awards.get(game);
			if (award && !award.revealedAt) award.revealedAt = new Date().toISOString();
		},
		retire(player: string, game: string) {
			const session = mine(player, game);
			if (session.status === 'playing' && session.gameDate < puzzleDay())
				session.status = 'retired';
		},
		collection: (player: string) => collection(player).map(strip),
		finishedOn: (player: string, days: string[]) =>
			new Map(
				[...sessions.values()]
					.filter(
						(s) => s.player === player && s.status === 'complete' && days.includes(s.gameDate)
					)
					.map((s) => [s.gameDate, s.flips])
			),
		/** Chris finished his this morning. */
		players: () => [
			{
				id: 'sample-chris',
				finishedAt: new Date(Date.parse(`${puzzleDay()}T21:40:00Z`)).toISOString()
			}
		]
	};
})();
