/**
 * The 42 tiles of the Jade Cabinet: one of each Season, Flower, Wind and Dragon, and the nine of
 * each suit. The ids match the database (mahjong_tile_ids) and jade-cabinet.json, in the cabinet's
 * own order, which is also the shelf order. `face` is the tile's drawing in the board's faces.json.
 *
 * Kept here rather than read from the cabinet file so a phone never loads the stories just to know
 * which tiles exist. tiles.test.ts checks the two agree.
 */

export const FAMILIES = [
	{ name: 'Seasons', chinese: '四季', size: 4 },
	{ name: 'Flowers', chinese: '四君子', size: 4 },
	{ name: 'Winds', chinese: '風', size: 4 },
	{ name: 'Dragons', chinese: '三元', size: 3 },
	{ name: 'Characters', chinese: '萬子', size: 9 },
	{ name: 'Circles', chinese: '筒子', size: 9 },
	{ name: 'Bamboo', chinese: '索子', size: 9 }
] as const;

export type Family = (typeof FAMILIES)[number]['name'];

export interface Tile {
	id: string;
	family: Family;
	rank: number;
	/** The drawing's name in prototypes/mahjong/faces.json (and the board that grows from it). */
	face: string;
}

const named = (family: Family, entries: [string, string][]): Tile[] =>
	entries.map(([id, face], i) => ({ id, family, rank: i + 1, face }));

const suit = (family: Family, prefix: string, face: string): Tile[] =>
	Array.from({ length: 9 }, (_, i) => ({
		id: `${prefix}-${i + 1}`,
		family,
		rank: i + 1,
		face: `${i + 1} ${face}`
	}));

export const TILES: readonly Tile[] = [
	...named('Seasons', [
		['season-spring', 'Spring'],
		['season-summer', 'Summer'],
		['season-autumn', 'Autumn'],
		['season-winter', 'Winter']
	]),
	...named('Flowers', [
		['flower-plum-blossom', 'Plum'],
		['flower-orchid', 'Orchid'],
		['flower-chrysanthemum', 'Chrysanthemum'],
		['flower-bamboo', 'Bamboo flower']
	]),
	...named('Winds', [
		['wind-east', 'East wind'],
		['wind-south', 'South wind'],
		['wind-west', 'West wind'],
		['wind-north', 'North wind']
	]),
	...named('Dragons', [
		['dragon-red', 'Red dragon'],
		['dragon-green', 'Green dragon'],
		['dragon-white', 'White dragon']
	]),
	...suit('Characters', 'characters', 'characters'),
	...suit('Circles', 'circles', 'dots'),
	...suit('Bamboo', 'bamboo', 'bamboo')
];

export const TILE_COUNT = TILES.length;

const byId = new Map(TILES.map((tile) => [tile.id, tile]));

export const tileById = (id: string) => byId.get(id);

export const isTileId = (id: string) => byId.has(id);

/** Flips a game takes: three rounds of six pairs, two flips a pair at the very least. */
export const MIN_FLIPS = 36;
