/**
 * Draws Bin Chicken's still pictures with the game's own scissors: every food, and for every
 * place its stamp and its view by day and by night, so the start card, the album, picking
 * tomorrow's place and postcards never need the game itself. Writes static/binchicken/food/,
 * stamps/ and places/ (<id>.webp and <id>-night.webp).
 *
 * Run it after changing how a food or a place looks, with the dev server running:
 *   npm run dev            (in one terminal)
 *   node tools/make-binchicken-pictures.mjs [http://localhost:5173]
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './browser.mjs';

const base = process.argv.find((arg) => arg.startsWith('http')) ?? 'http://localhost:5173';
const root = fileURLToPath(new URL('..', import.meta.url));

const browser = await launchBrowser();
const page = await browser.newPage({
	bypassCSP: true,
	// The app's service worker reloads the page when it takes over; it isn't needed here.
	serviceWorkers: 'block'
});
page.on('pageerror', (error) => console.error('page:', error.message));
await page.goto(`${base}/privacy`, { waitUntil: 'networkidle' });
const pictures = await page.evaluate(async (src) => {
	const { foodPicture, placePicture } = await import(`${src}/game/engine.ts`);
	const { FOOD } = await import(`${src}/food.ts`);
	const { PLACES } = await import(`${src}/places.ts`);
	const file = (canvas) => canvas.toDataURL('image/webp', 0.86).split(',')[1];
	return {
		food: Object.entries(FOOD).map(([id, { width, height }]) => [
			id,
			file(foodPicture(id, width, height))
		]),
		stamps: Object.keys(PLACES).map((id) => [id, file(placePicture(id, false, true))]),
		places: Object.keys(PLACES).flatMap((id) => [
			[id, file(placePicture(id, false))],
			[`${id}-night`, file(placePicture(id, true))]
		])
	};
}, `/@fs${root}src/lib/features/binchicken`);

for (const [folder, all] of Object.entries(pictures)) {
	const out = `${root}static/binchicken/${folder}/`;
	mkdirSync(out, { recursive: true });
	for (const [id, data] of all) writeFileSync(`${out}${id}.webp`, Buffer.from(data, 'base64'));
	console.log(`${all.length} in static/binchicken/${folder}/`);
}
await browser.close();
