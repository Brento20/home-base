/**
 * A game as it's saved: the day's 18 faces in three rounds, the round, and the table once dealt.
 * Saved after each turn (mahjong_save, 12 KB at most), so coming back lays out the exact table.
 * Kept apart from the 3D table so the page and the tests can read it without loading three.js.
 */

import { TILES } from '../tiles.js';

const FACE_NAMES = new Set(TILES.map((tile) => tile.face));

/** What's saved of a game: the day's 18 faces in three rounds, and the table as it stands. */
export interface SavedBoard {
	v: 1;
	deck: string[][];
	round: number;
	/** The faces by slot once dealt (null while the round's tiles are still being washed). */
	layout: string[] | null;
	/** Slots whose pairs have been found. */
	gone: number[];
	/** A tile turned up and waiting for its partner. */
	selected?: number;
}

/** A new game's faces: 18 different tiles of the 42, six for each round. */
export function newDeck(random = Math.random): string[][] {
	const names = TILES.map((tile) => tile.face);
	for (let i = names.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[names[i], names[j]] = [names[j], names[i]];
	}
	return [0, 1, 2].map((round) => names.slice(round * 6, round * 6 + 6));
}

/** A saved board the table can use, or null (a broken or unknown one starts the round again). */
export function readBoard(value: unknown): SavedBoard | null {
	if (!value || typeof value !== 'object') return null;
	const board = value as Partial<SavedBoard>;
	const isFace = (name: unknown) => typeof name === 'string' && FACE_NAMES.has(name);
	if (
		board.v !== 1 ||
		!Array.isArray(board.deck) ||
		board.deck.length !== 3 ||
		!board.deck.every((round) => Array.isArray(round) && round.length === 6 && round.every(isFace))
	)
		return null;
	const round = Number(board.round);
	if (![1, 2, 3].includes(round)) return null;
	let layout: string[] | null = null;
	let gone: number[] = [];
	if (Array.isArray(board.layout) && board.layout.length === 12) {
		const faces = board.deck[round - 1];
		const fits = faces.every((face) => board.layout!.filter((name) => name === face).length === 2);
		if (fits) {
			layout = board.layout as string[];
			gone = Array.isArray(board.gone)
				? [
						...new Set(
							board.gone.filter((slot) => Number.isInteger(slot) && slot >= 0 && slot < 12)
						)
					]
				: [];
			// Pairs leave together: a slot whose partner isn't gone isn't gone either.
			gone = gone.filter((slot) =>
				gone.some((other) => other !== slot && layout![other] === layout![slot])
			);
		}
	}
	const selected = Number(board.selected);
	const keepSelected =
		layout !== null &&
		Number.isInteger(selected) &&
		selected >= 0 &&
		selected < 12 &&
		!gone.includes(selected);
	return {
		v: 1,
		deck: board.deck as string[][],
		round,
		layout,
		gone,
		...(keepSelected ? { selected } : {})
	};
}
