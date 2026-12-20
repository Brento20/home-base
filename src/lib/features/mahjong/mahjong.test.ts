import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cabinetEntry, shelf } from './cabinet.server.js';
import { newDeck, readBoard } from './board/saved.js';
import { clockTime, nextGameLine } from './day.js';
import { verseColumns } from './verse.js';
import { baoyuState } from './card.js';
import cabinetFile from './jade-cabinet.json';
import { FAMILIES, MIN_FLIPS, TILES, tileById } from './tiles.js';

const entries = cabinetFile['Jade Cabinet'];
const faces = JSON.parse(readFileSync('prototypes/mahjong/faces.json', 'utf8')) as {
	name: string;
}[];
const migration = readFileSync('supabase/migrations/20261231000000_mahjong.sql', 'utf8');

describe('the 42 tiles', () => {
	it('match the Jade Cabinet, in its order', () => {
		expect(TILES.map((t) => t.id)).toEqual(entries.map((e) => e.tile.id));
		for (const entry of entries) {
			const tile = tileById(entry.tile.id)!;
			expect(tile.family).toBe(entry.tile.family);
			expect(tile.rank).toBe(entry.tile.rank);
		}
	});

	it('have the family sizes the cabinet gives', () => {
		for (const family of FAMILIES) {
			const members = TILES.filter((t) => t.family === family.name);
			expect(members).toHaveLength(family.size);
			for (const t of members)
				expect(entries.find((e) => e.tile.id === t.id)!.tile.familySize).toBe(family.size);
		}
		expect(TILES).toHaveLength(42);
	});

	it('draw the same faces in the app as in the prototype', () => {
		expect(readFileSync('prototypes/mahjong/faces.json', 'utf8')).toBe(
			readFileSync('src/lib/features/mahjong/board/faces.json', 'utf8')
		);
	});

	it('each have a drawing on the board, all different', () => {
		const names = new Set(faces.map((f) => f.name));
		for (const tile of TILES) expect(names.has(tile.face), tile.face).toBe(true);
		expect(new Set(TILES.map((t) => t.face)).size).toBe(42);
	});

	it('are the same list the database draws from', () => {
		const list = migration.match(/mahjong_tile_ids\(\)[\s\S]*?array\[([\s\S]*?)\]/)![1];
		expect([...list.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1])).toEqual(TILES.map((t) => t.id));
		expect(migration).toContain(`flip_count < ${MIN_FLIPS}`);
	});
});

describe('the cabinet', () => {
	it('has every part of every story', async () => {
		for (const entry of entries) {
			const where = entry.tile.id;
			expect(entry.name.english && entry.name.chinese && entry.name.pinyin, where).toBeTruthy();
			expect(entry.pronunciation.soundsLike && entry.pronunciation.tip, where).toBeTruthy();
			expect(entry.story.title && entry.story.genre, where).toBeTruthy();
			expect(entry.story.introduction.length, where).toBeGreaterThan(0);
			expect(entry.story.passage.chinese, where).toBeTruthy();
			expect(entry.story.passage.english.length, where).toBeGreaterThan(0);
			expect(entry.story.closing.length, where).toBeGreaterThan(0);
			expect(entry.meaning.length, where).toBeGreaterThan(0);
			expect(entry.characters.terms.length, where).toBeGreaterThan(0);
			for (const term of entry.characters.terms)
				expect(term.chinese && term.pinyin && term.english, where).toBeTruthy();
			expect(entry.reflection && entry.didYouKnow, where).toBeTruthy();
			const archive = entry.fromTheArchives;
			expect(archive.work && archive.attribution && archive.editorialNote, where).toBeTruthy();
			expect(archive.sources.length, where).toBeGreaterThan(0);
			for (const source of archive.sources) {
				const url = new URL(source.url);
				expect(url.protocol, source.url).toBe('https:');
				expect(url.hostname.endsWith(source.publisherDomain), source.url).toBe(true);
				expect(source.title, source.url).toBeTruthy();
			}
		}
		expect((await cabinetEntry('season-spring'))?.name.chinese).toBe('春');
		expect(await cabinetEntry('../../etc')).toBeUndefined();
	});

	it('shelves names only', async () => {
		const tiles = await shelf();
		expect(tiles).toHaveLength(42);
		expect(tiles[0]).toEqual({
			id: 'season-spring',
			family: 'Seasons',
			rank: 1,
			face: 'Spring',
			english: 'Spring',
			chinese: '春',
			pinyin: 'Chūn'
		});
		expect(JSON.stringify(tiles)).not.toContain('story');
	});
});

describe('when the next game opens', () => {
	const sydney = 'Australia/Sydney';

	it('says the time the way people do', () => {
		expect(clockTime(new Date('2026-12-20T15:00:00Z'), sydney)).toBe('2 am');
		expect(clockTime(new Date('2026-12-20T15:30:00Z'), sydney)).toBe('2:30 am');
	});

	it('is tomorrow during the day, today just after midnight', () => {
		const next = '2026-12-21T02:00:00+11:00';
		expect(nextGameLine(next, '2026-12-20T21:00:00+11:00', sydney)).toBe('Next game tomorrow');
		expect(nextGameLine('2026-12-20T02:00:00+11:00', '2026-12-20T00:30:00+11:00', sydney)).toBe(
			'Next game today'
		);
	});

	it('is still tomorrow on the night the clocks go forward', () => {
		expect(nextGameLine('2026-10-04T03:00:00+11:00', '2026-10-03T20:00:00+10:00', sydney)).toBe(
			'Next game tomorrow'
		);
	});

	it('is still tomorrow on the night the clocks go back', () => {
		expect(nextGameLine('2027-04-04T02:00:00+11:00', '2027-04-03T20:00:00+11:00', sydney)).toBe(
			'Next game tomorrow'
		);
	});

	it('follows the home, wherever it is', () => {
		expect(
			nextGameLine('2027-03-14T03:00:00-04:00', '2027-03-13T19:00:00-05:00', 'America/New_York')
		).toBe('Next game tomorrow');
	});
});

describe('a saved table', () => {
	const deck = newDeck();
	const layout = deck[0].flatMap((face) => [face, face]);

	it('deals 18 different faces, six a round', () => {
		expect(deck.map((round) => round.length)).toEqual([6, 6, 6]);
		expect(new Set(deck.flat()).size).toBe(18);
	});

	it('comes back exactly as it was', () => {
		const board = { v: 1, deck, round: 1, layout, gone: [0, 1] };
		expect(readBoard(JSON.parse(JSON.stringify(board)))).toEqual(board);
		expect(JSON.stringify(board).length).toBeLessThan(12_000);
	});

	it('keeps a tile turned up and waiting for its partner', () => {
		expect(readBoard({ v: 1, deck, round: 1, layout, gone: [0, 1], selected: 5 })?.selected).toBe(
			5
		);
		expect(
			readBoard({ v: 1, deck, round: 1, layout, gone: [0, 1], selected: 1 })
		).not.toHaveProperty('selected');
		expect(
			readBoard({ v: 1, deck, round: 1, layout: null, gone: [], selected: 3 })
		).not.toHaveProperty('selected');
	});

	it('is still mid-wash when nothing has been dealt', () => {
		expect(readBoard({ v: 1, deck, round: 2, layout: null, gone: [] })).toEqual({
			v: 1,
			deck,
			round: 2,
			layout: null,
			gone: []
		});
	});

	it('never takes away half a pair, or a slot that isn’t there', () => {
		expect(readBoard({ v: 1, deck, round: 1, layout, gone: [0, 2, 99, -1] })?.gone).toEqual([]);
	});

	it('starts the round again from a layout that doesn’t match its faces', () => {
		const wrong = [...layout.slice(0, 11), deck[1][0]];
		expect(readBoard({ v: 1, deck, round: 1, layout: wrong, gone: [] })?.layout).toBeNull();
	});

	it('refuses what isn’t a board', () => {
		expect(readBoard(null)).toBeNull();
		expect(readBoard({ v: 2, deck, round: 1 })).toBeNull();
		expect(readBoard({ v: 1, deck: [['Not a tile']], round: 1 })).toBeNull();
		expect(readBoard({ v: 1, deck, round: 4 })).toBeNull();
	});
});

describe('verse in columns', () => {
	it('sets a regular poem one line to a column, without punctuation', () => {
		expect(verseColumns('春眠不覺曉，處處聞啼鳥。夜來風雨聲，花落知多少。')).toEqual([
			'春眠不覺曉',
			'處處聞啼鳥',
			'夜來風雨聲',
			'花落知多少'
		]);
	});

	it('keeps prose and uneven lines across the page', () => {
		expect(verseColumns('臥看牽牛織女星')).toBeNull();
		expect(verseColumns('天下皆知美之為美，斯惡已。')).toBeNull();
	});

	it('suits most of the cabinet’s passages, not all', () => {
		const columns = entries.filter((e) => verseColumns(e.story.passage.chinese));
		expect(columns.length).toBeGreaterThan(30);
		expect(columns.length).toBeLessThan(entries.length);
	});
});

describe('the Today card', () => {
	const award = (revealedAt: string | null) => ({ revealedAt });
	const day = (over: Partial<Parameters<typeof baoyuState>[0]>) => ({
		session: null,
		olderSession: null,
		award: null,
		unseen: [],
		...over
	});

	it('is ready until you play, and opening it never starts a game', () => {
		expect(baoyuState(day({}))).toBe('ready');
	});

	it('shows the game on the table, today’s or yesterday’s', () => {
		expect(baoyuState(day({ session: { status: 'playing' } }))).toBe('playing');
		expect(baoyuState(day({ olderSession: {} }))).toBe('playing');
	});

	it('puts a waiting treasure first, even one from yesterday', () => {
		expect(baoyuState(day({ session: { status: 'complete' }, award: award(null) }))).toBe(
			'waiting'
		);
		expect(baoyuState(day({ session: { status: 'playing' }, unseen: [{}] }))).toBe('waiting');
	});

	it('shows today’s treasure once it’s turned over', () => {
		expect(
			baoyuState(day({ session: { status: 'complete' }, award: award('2026-12-20T00:00:00Z') }))
		).toBe('revealed');
	});
});
