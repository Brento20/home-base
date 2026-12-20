/**
 * The Jade Cabinet: a story for each of the 42 tiles (jade-cabinet.json, kept exactly as written).
 * Loaded only when someone opens a treasure or the cabinet, so the game and Today never pay for it.
 * The shelf needs only names; a whole entry goes out only for a tile the person has collected.
 */

import { TILES, tileById, type Family } from './tiles.js';

export interface CabinetSource {
	title: string;
	publisherDomain: string;
	url: string;
}

export interface CabinetEntry {
	tile: {
		id: string;
		family: Family;
		rank: number;
		familySize: number;
		symbol: string;
		pairedWind: string | null;
		unicode: string;
		readingMinutes: number;
	};
	name: { english: string; chinese: string; pinyin: string };
	pronunciation: { language: string; soundsLike: string; tip: string };
	story: {
		title: string;
		genre: string;
		introduction: string[];
		passage: { chinese: string; english: string[] };
		closing: string[];
	};
	meaning: string[];
	characters: { terms: { chinese: string; pinyin: string; english: string }[]; tip: string };
	reflection: string;
	didYouKnow: string;
	fromTheArchives: {
		heading: string;
		work: string;
		chineseTitle: string;
		attribution: string;
		editorialNote: string;
		sources: CabinetSource[];
	};
}

/** What the shelf shows for a tile, collected or not: its name, never its story. */
export interface ShelfTile {
	id: string;
	family: Family;
	rank: number;
	face: string;
	english: string;
	chinese: string;
	pinyin: string;
}

/** What the reveal and the shelf show of a tile you own: its names and place, never its story. */
export interface TreasureCard {
	id: string;
	family: Family;
	rank: number;
	familySize: number;
	face: string;
	english: string;
	chinese: string;
	pinyin: string;
	soundsLike: string;
}

let entries: Map<string, CabinetEntry> | undefined;

async function cabinet() {
	if (!entries) {
		const file = (await import('./jade-cabinet.json')).default as unknown as {
			'Jade Cabinet': CabinetEntry[];
		};
		entries = new Map(file['Jade Cabinet'].map((entry) => [entry.tile.id, entry]));
	}
	return entries;
}

/** One tile's whole story, or undefined for an id that isn't a tile. */
export async function cabinetEntry(id: string) {
	if (!tileById(id)) return undefined;
	return (await cabinet()).get(id);
}

/** All 42 tiles in shelf order, names only. */
export async function shelf(): Promise<ShelfTile[]> {
	const all = await cabinet();
	return TILES.map((tile) => {
		const { name } = all.get(tile.id)!;
		return { ...tile, english: name.english, chinese: name.chinese, pinyin: name.pinyin };
	});
}

/** Cards for these tiles (only ever ones the person owns), by id. */
export async function treasureCards(ids: Iterable<string>): Promise<Record<string, TreasureCard>> {
	const all = await cabinet();
	const cards: Record<string, TreasureCard> = {};
	for (const id of ids) {
		const tile = tileById(id);
		const entry = all.get(id);
		if (!tile || !entry) continue;
		cards[id] = {
			id,
			family: tile.family,
			rank: tile.rank,
			familySize: entry.tile.familySize,
			face: tile.face,
			english: entry.name.english,
			chinese: entry.name.chinese,
			pinyin: entry.name.pinyin,
			soundsLike: entry.pronunciation.soundsLike
		};
	}
	return cards;
}

let svgs: Map<string, string> | undefined;

/** A tile's carved face as SVG (the board's own drawing), for the reader. */
export async function faceDrawing(face: string) {
	if (!svgs) {
		const list = (await import('./board/faces.json')).default as { name: string; svg: string }[];
		svgs = new Map(list.map((f) => [f.name, f.svg]));
	}
	return svgs.get(face);
}
