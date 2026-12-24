/**
 * The pieces every screen shares are drawn once. This reads the source and fails when a screen
 * starts drawing its own: a back link, a page's top row, a corner or a pill by hand.
 */
import { readFileSync } from 'node:fs';
import { glob } from 'node:fs/promises';
import { expect, test } from 'vitest';

const files: { path: string; source: string }[] = [];
for await (const path of glob('src/**/*.svelte'))
	files.push({ path: path.replaceAll('\\', '/'), source: readFileSync(path, 'utf8') });

const where = (found: (file: { path: string; source: string }) => boolean) =>
	files
		.filter(found)
		.map((file) => file.path)
		.sort();

test('a back link comes from BackLink, never by hand', () => {
	expect(files.length).toBeGreaterThan(100);
	expect(
		where(
			({ path, source }) =>
				!path.endsWith('ui/BackLink.svelte') &&
				/class="[^"]*button-quiet[^"]*"[^>]*>\s*<Icon\s+name="back"/.test(source)
		)
	).toEqual([]);
});

test('only the shared headers place a back link', () => {
	expect(where(({ source }) => source.includes('<BackLink'))).toEqual([
		'src/lib/ui/GameBar.svelte',
		'src/lib/ui/PageHeader.svelte',
		'src/lib/ui/SoloScreen.svelte'
	]);
});

test('cards, tiles, fields and pills use the corner tokens', () => {
	// 16 to 28px is a card's, a tile's or a field's corner; smaller ones sit inside those. The
	// postcards are paper, with corners of their own.
	expect(
		where(
			({ path, source }) =>
				!/Postcard/.test(path) && /border-radius: (1[6-9]|2[0-8]|999)px;/.test(source)
		)
	).toEqual([]);
});
