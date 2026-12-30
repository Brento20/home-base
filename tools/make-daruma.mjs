/**
 * Paints the Daruma a goal lives in, with its eyes left blank: Mt Fuji in front of a gold sun, a
 * branch of cherry blossom each side, and grain for light and shade. Writes three sizes to
 * src/lib/features/goals/daruma/ (the smallest is a simpler drawing with no grain, for rows).
 * They're pictures because the grain comes from filters, too slow to work out while it rocks.
 *
 *   node tools/make-daruma.mjs
 *
 * Daruma.svelte draws the pupils, the shadow and the brush in the same 120 by 120 box, so if
 * the eyes move here, move them there.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './browser.mjs';

/** Small stays under 4 KB, so it's built into the page and never pops in late. */
const SIZES = { small: 132, medium: 300, large: 640 };

const RED = '#c9301f';
const DEEP = '#7d1410';
const CREAM = '#fbeedb';
const FACE_CREAM = '#fbf0de';
const INK = '#1b1311';
const NAVY = '#23344e';
const PINK = '#f8c9c6';
const GOLD = '#e0ab4b';
const MOUTH = '#c8261d';

const BODY =
	'M60 5C84.5 5 101.5 20 104 47C106 72 99.5 90 87 99.5C87.5 104 86.5 108 85 109.8C77 113.6 43 113.6 35 109.8C33.5 108 32.5 104 33 99.5C20.5 90 14 72 16 47C18.5 20 35.5 5 60 5Z';
const FACE =
	'M60 29.5C69 26 84 25.5 90.5 30C97 35.5 97 48.5 93.5 58.5C90.5 67 83 69.5 60 69.5C37 69.5 29.5 67 26.5 58.5C23 48.5 23 35.5 29.5 30C36 25.5 51 26 60 29.5Z';
// The crane (brows) and the tortoise (whiskers), each a cloud of ink with the bristles' gaps cut out.
const BROW =
	'M56 36.5C52.5 28.5 42 25.8 34 28.6C26.8 31.2 25.8 39 29.2 46C31.2 41 34.2 37.6 38.8 35.8C44.5 33.7 50.5 34.2 56 36.5Z';
const CHEEK =
	'M52.5 61C47 57.6 41.5 58.4 37 56C33.2 54 31 51.2 29 48.2C25.8 54.5 27.6 62.8 34 65.6C41 68.4 49 67 52.5 61Z';
const GAPS = [
	[28.5, 32.5, 33, 33, 38, 35, 0.55],
	[27, 37.5, 30, 37.5, 33.5, 38.5, 0.5],
	[35, 28, 40, 29.5, 45, 33, 0.5],
	[27.5, 57, 32, 57.5, 37.5, 59, 0.5],
	[30.5, 63, 36, 61.5, 42, 61.2, 0.55],
	[39, 67, 43, 64, 48, 62, 0.5]
];
const PETAL = 'M0 -.3C-2.7 -1.7 -2.7 -4.5 -1 -5.5L0 -4.6L1 -5.5C2.7 -4.5 2.7 -1.7 0 -.3Z';

/** One brush stroke from a to b, bowed through c and fattest there. */
function stroke([ax, ay, cx, cy, bx, by, fat]) {
	const length = Math.hypot(bx - ax, by - ay);
	const x = (-(by - ay) / length) * fat;
	const y = ((bx - ax) / length) * fat;
	return `<path d="M${ax} ${ay}Q${cx + x} ${cy + y} ${bx} ${by}Q${cx - x} ${cy - y} ${ax} ${ay}Z"/>`;
}
const mirrored = (drawing) => `${drawing}<g transform="matrix(-1 0 0 1 120 0)">${drawing}</g>`;

const fuji = (x, y, scale) => `<g transform="translate(${x} ${y}) scale(${scale})">
	<path fill="${NAVY}" d="M-40 27C-22 23.5 -11 13 -4.6 .6Q-2.5 -.6 -1 .4T2 .1T4.6 .6C11 13 22 23.5 40 27Z"/>
	<path fill="${CREAM}" d="M-4.6 .6Q-2.5 -.6 -1 .4T2 .1T4.6 .6C7 5.2 10 9.6 13.6 13.4L9.4 11.4L7.6 15.6L4 11L.4 17.2L-3.2 11.2L-6.8 15L-8.8 11.2L-13.6 13.4C-10 9.6 -7 5.2 -4.6 .6Z"/>
</g>`;

const petal = (x, y, scale, turn) =>
	`<path d="${PETAL}" fill="${PINK}" transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})"/>`;
const around = (offset, drawing) =>
	[0, 1, 2, 3, 4].map((n) => `<g transform="rotate(${offset + n * 72})">${drawing}</g>`).join('');
const blossom = (
	x,
	y,
	scale,
	turn = 0
) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">
	<g fill="${PINK}">${around(0, `<path d="${PETAL}"/>`)}</g>
	<g stroke="${MOUTH}" stroke-width=".55" stroke-linecap="round">${around(36, '<path d="M0 0V-2.3"/>')}</g>
	<circle r=".8" fill="${MOUTH}"/>
</g>`;

const sun = (radius) => `<circle cx="60" cy="84" r="${radius}" fill="${GOLD}"/>`;
const SCENE = [
	sun(13),
	fuji(60, 82, 0.72),
	`<g fill="${INK}">`,
	...[
		[104, 70, 92, 79, 76, 77.5, 1],
		[94, 75.5, 90, 83, 82, 87, 0.7],
		[16, 70, 26, 80, 40, 79, 1],
		[26, 76, 30, 85, 36, 89, 0.7]
	].map(stroke),
	'</g>',
	blossom(91, 77, 0.95, 8),
	blossom(82, 77.5, 0.62, 40),
	blossom(84.5, 86.5, 0.75, 12),
	blossom(98, 72.5, 0.7),
	blossom(29, 77.5, 0.95, -8),
	blossom(38.5, 79.5, 0.62),
	blossom(34.5, 88, 0.75, 30),
	blossom(22, 72.5, 0.7, 20),
	petal(74, 92, 0.5, 60),
	petal(46, 93, 0.5, -30)
].join('');
const SMALL_SCENE = [
	sun(14),
	fuji(60, 82, 0.8),
	blossom(30, 81, 1.15),
	blossom(90, 81, 1.15, 20)
].join('');

/** Turns soft shade into specks of one colour: the darker the shade, the closer the specks. */
const grain = (id, colour, threshold, seed, hardness = 4.5) => `
<filter id="${id}" x="0" y="0" width="120" height="120" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
	<feTurbulence type="fractalNoise" baseFrequency="1.9" numOctaves="2" seed="${seed}"/>
	<feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0" result="noise"/>
	<feComposite in="SourceAlpha" in2="noise" operator="arithmetic" k2="1.12" k3="1" k4="${-threshold}"/>
	<feComponentTransfer result="specks"><feFuncA type="linear" slope="${hardness}"/></feComponentTransfer>
	<feFlood flood-color="${colour}"/>
	<feComposite in2="specks" operator="in"/>
</filter>`;
const soft = (cx, cy, rx, ry, more = '') =>
	`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#shade)" ${more}/>`;

function daruma(size, small) {
	const only = (drawing) => (small ? '' : drawing);
	const eye = (x) =>
		`<circle cx="${x}" cy="46.5" r="7.6" fill="#fffdf7" stroke="${INK}" stroke-width="${small ? 1.9 : 1.3}"/>`;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}" style="display:block">
	<defs>
		<radialGradient id="shade"><stop offset="0" stop-opacity=".62"/><stop offset=".35" stop-opacity=".46"/><stop offset=".7" stop-opacity=".17"/><stop offset="1" stop-opacity="0"/></radialGradient>
		<radialGradient id="light"><stop offset="0" stop-opacity=".5"/><stop offset="1" stop-opacity="0"/></radialGradient>
		${grain('dark', DEEP, 0.825, 3)}${grain('bright', '#ee7a5e', 0.805, 8)}${grain('tan', '#c9a57c', 0.815, 6)}${grain('dust', '#7a2a1c', 0.63, 5, 7)}
		<clipPath id="body"><path d="${BODY}"/></clipPath><clipPath id="face"><path d="${FACE}"/></clipPath>
	</defs>
	<path d="${BODY}" fill="${RED}"/>
	<g clip-path="url(#body)">
		${small ? `<path d="M86 5C122 30 112 90 84 113H120V0Z" fill="${DEEP}" opacity=".25"/>` : ''}
		${only(`<g filter="url(#dark)">${soft(60, 71, 47, 6)}${soft(60, 113, 44, 15)}${soft(110, 60, 27, 58)}${soft(12, 80, 15, 40, 'opacity=".6"')}</g>
		<g filter="url(#bright)"><ellipse cx="46" cy="16" rx="32" ry="13" fill="url(#light)" transform="rotate(-12 46 16)"/></g>`)}
		${small ? SMALL_SCENE : SCENE}
		<path d="M20 100.3Q60 104.5 100 100.3V120H20Z" fill="${RED}"/>
		<path d="M33 101.3Q60 104.8 87 101.3" fill="none" stroke="${DEEP}"/>
		${only(`<g filter="url(#dark)">${soft(60, 115, 44, 13)}</g>
		<rect width="120" height="120" fill-opacity="0" filter="url(#dust)" opacity=".16"/>`)}
	</g>
	<path d="${FACE}" fill="${FACE_CREAM}" stroke="${DEEP}" stroke-width="1.1"/>
	${only(`<g clip-path="url(#face)"><g filter="url(#tan)">${soft(60, 27, 40, 8)}${soft(97, 52, 10, 26)}</g></g>`)}
	<g fill="${INK}">${mirrored(`<path d="${BROW}"/><path d="${CHEEK}"/>`)}</g>
	${only(`<g fill="${FACE_CREAM}">${mirrored(GAPS.map(stroke).join(''))}</g>
	<path d="M53.5 57Q56.2 53.8 58.3 56.6M66.5 57Q63.8 53.8 61.7 56.6" fill="none" stroke="${MOUTH}" stroke-width="1.3" stroke-linecap="round"/>`)}
	<path d="M55 63.2H65" stroke="${MOUTH}" stroke-width="${small ? 2.6 : 2.1}" stroke-linecap="round"/>
	${eye(45.5)}${eye(74.5)}
</svg>`;
}

const out = fileURLToPath(new URL('../src/lib/features/goals/daruma/', import.meta.url));
mkdirSync(out, { recursive: true });
const browser = await launchBrowser();
// A window with room to spare: resizing it to fit repeats the picture down the page.
const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
for (const [name, size] of Object.entries(SIZES)) {
	await page.setContent(
		`<style>body{margin:0;background:none}</style>${daruma(size, name === 'small')}`
	);
	const png = (
		await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } })
	).toString('base64');
	const webp = await page.evaluate(
		async ([src, quality]) => {
			const image = new Image();
			image.src = src;
			await image.decode();
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = image.width;
			canvas.getContext('2d').drawImage(image, 0, 0);
			return canvas.toDataURL('image/webp', quality).split(',')[1];
		},
		[`data:image/png;base64,${png}`, name === 'small' ? 0.8 : 0.88]
	);
	const data = Buffer.from(webp, 'base64');
	writeFileSync(`${out}${name}.webp`, data);
	console.log(`${name}.webp (${Math.round(data.length / 1024)} KB)`);
}
await browser.close();
