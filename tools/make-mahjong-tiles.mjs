/**
 * Draws the Jade Cabinet's shelf pictures: every tile face up, and one jade back, rendered by the
 * game's own table (board/table.ts, showcase mode) so the shelves show the real jade and bone
 * without running 42 live renderers. Writes static/mahjong/tiles/<tile id>.webp and back.webp.
 *
 * Run it after changing the tiles' look or faces, with the dev server running:
 *   npm run dev            (in one terminal)
 *   node tools/make-mahjong-tiles.mjs [http://localhost:5173] [--all]
 * Pictures already there are kept unless --all, so an interrupted run carries on where it stopped.
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const base = process.argv.find((arg) => arg.startsWith('http')) ?? 'http://localhost:5173';
const all = process.argv.includes('--all');
const root = fileURLToPath(new URL('..', import.meta.url));
const src = `${root}src/`;
const out = `${root}static/mahjong/tiles/`;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
	// Without Playwright's own browser, PLAYWRIGHT_CHANNEL=chrome uses Chrome.
	channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
	// Software WebGL works everywhere (and gives the same picture on every machine).
	args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
// A fresh page every few pictures: software WebGL runs out of room after a handful.
const BATCH = 3;
let page = null;
let drawn = 0;

async function open() {
	await page?.close().catch(() => {});
	page = await browser.newPage({
		viewport: { width: 400, height: 400 },
		deviceScaleFactor: 2,
		colorScheme: 'dark',
		bypassCSP: true,
		// The app's service worker reloads the page when it takes over; it isn't needed here.
		serviceWorkers: 'block'
	});
	page.setDefaultTimeout(0);
	page.on('pageerror', (error) => console.error('page:', error.message));
	await page.goto(`${base}/privacy`, { waitUntil: 'networkidle' });
	await page.evaluate(async (src) => {
		const { createTable } = await import(`/@fs${src}lib/features/mahjong/board/table.ts`);
		const host = document.createElement('div');
		host.style.cssText = 'position:fixed;left:0;top:0;width:160px;height:208px;z-index:99999';
		document.body.append(host);
		const quiet = () => {};
		window.__table = await createTable(
			host,
			{
				change: quiet,
				touched: quiet,
				save: quiet,
				finished: quiet,
				announce: quiet,
				treasureTap: quiet
			},
			{ showcase: true, reduceMotion: true }
		);
	}, src);
	drawn = 0;
}

/** One picture: the face up, or (for the back) turned over. */
async function draw(face, back) {
	if (!page || drawn >= BATCH) await open();
	drawn++;
	return page.evaluate(
		async ([face, back]) => {
			const table = window.__table;
			// The back: the tile as it first arrives, lying face down.
			if (back) await table.presentTreasure({ instant: true });
			else await table.showTreasure(face);
			// The picture is drawn straight from the scene, so nothing needs to settle first. It's
			// cropped to the same tight frame for every tile (the reader lines its live tile up
			// with this frame: .live-tile in cabinet/[id]/+page.svelte).
			const full = new Image();
			full.src = table.snapshot('image/png');
			await full.decode();
			const [x, y, w, h] = [0.11875, 0.0673, 0.76875, 0.7885].map((f, i) =>
				Math.round(f * (i % 2 ? full.height : full.width))
			);
			const crop = document.createElement('canvas');
			crop.width = w;
			crop.height = h;
			crop.getContext('2d').drawImage(full, x, y, w, h, 0, 0, w, h);
			return crop.toDataURL('image/webp', 0.86);
		},
		[face, back]
	);
}

// The tile list, from the same file the app uses.
const tiles = await (async () => {
	await open();
	return page.evaluate(async (src) => {
		const { TILES } = await import(`/@fs${src}lib/features/mahjong/tiles.ts`);
		return TILES.map((tile) => [tile.id, tile.face]);
	}, src);
})();
const jobs = [
	...tiles.map(([id, face]) => ({ id, face, back: false })),
	{ id: 'back', face: 'Spring', back: true }
];
let bytes = 0;
let done = 0;
for (const job of jobs) {
	const file = `${out}${job.id}.webp`;
	if (!all && existsSync(file)) continue;
	for (let attempt = 0; ; attempt++) {
		try {
			// A picture takes a few seconds in software WebGL; much longer means the page is stuck.
			const url = await Promise.race([
				draw(job.face, job.back),
				new Promise((_, reject) => setTimeout(() => reject(new Error('stuck')), 60_000))
			]);
			const data = Buffer.from(url.split(',')[1], 'base64');
			writeFileSync(file, data);
			bytes += data.length;
			done++;
			console.log(`${job.id} (${Math.round(data.length / 1024)} KB)`);
			break;
		} catch (problem) {
			// The dev server reloaded the page: set the table out again and carry on.
			if (attempt > 3) throw problem;
			console.log(`  again (${problem.message.split('\n')[0]})`);
			page = null;
		}
	}
}
console.log(`${done} pictures drawn, ${Math.round(bytes / 1024)} KB, in static/mahjong/tiles`);
await browser.close();
