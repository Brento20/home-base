/** The food, drawn. Feet at 0,0, growing up; what it's all worth is in ../food.ts. */
import type { FoodId } from '../food.js';
import { LOCAL_SPRITE } from './local-food-art.js';
import {
	P,
	at,
	blob,
	box,
	fill,
	g,
	inked,
	line,
	onCanvas,
	pen,
	poly,
	texture
} from './scissors.js';
import { density } from './stage.js';
import { TAU, game } from './state.js';
import type { Draw } from './types.js';

const SPRITE: Record<FoodId, Draw> = {
	chips() {
		for (const [x, r] of [
			[-7, -0.4],
			[-3, -0.12],
			[1, 0.1],
			[5, 0.3],
			[8, 0.55]
		])
			at(x, -4, () => box(-1.9, -11, 3.8, 14, 1, r > 0 ? '#ffcf4a' : '#f2a92a'), r);
		poly(
			[
				[-12, -6],
				[12, -6],
				[9, 1],
				[-9, 1]
			],
			'#d9512f'
		);
		poly(
			[
				[-11.4, -4.2],
				[11.4, -4.2],
				[10.8, -2],
				[-10.8, -2]
			],
			'#fff3dc'
		);
	},
	prawn() {
		poly(
			[
				[-9, -5],
				[-16, 1],
				[-10, 2],
				[-7, 4],
				[-4, -1]
			],
			'#d9502d'
		);
		for (let i = 0; i < 6; i++) {
			const a = Math.PI * (0.94 + i * 0.19);
			at(
				1 + Math.cos(a) * 8,
				-4 + Math.sin(a) * 8,
				() => box(-3.4, -4.4 + i * 0.1, 6.8, 8.8, 3, i % 2 ? '#f58a5e' : '#ffa27a'),
				a
			);
		}
		blob(10, -5, 4.6, 5, '#ffa27a');
		blob(11, -6, 1.4, 1.4, '#33211a');
		poly(
			[
				[11, -9],
				[18, -15],
				[13, -8]
			],
			'#d9502d'
		);
	},
	fairy() {
		poly(
			[
				[-13, 0],
				[13, 0],
				[0, -9]
			],
			'#c98f45'
		);
		poly(
			[
				[-12, -2.4],
				[12, -2.4],
				[0, -10.5]
			],
			'#fff6e3'
		);
		(
			[
				['#e2452f', -5, -4],
				['#1f8fb3', 0, -7],
				['#4aa564', 4, -4],
				['#f29bc1', -1, -3.6],
				['#ffc93c', 7, -3.4],
				['#7a4fa3', -8, -3.3]
			] as const
		).forEach(([c, x, y]) => blob(x, y, 1.3, 1.3, c));
	},
	roll() {
		box(-14, -11, 28, 12, 6, '#b9702b');
		box(-14, -12, 28, 9, 5, '#e3a04a');
		for (let x = -8; x < 10; x += 6) {
			g.beginPath();
			g.moveTo(x, -11);
			g.lineTo(x + 3, -5);
			line('#b9702b', 1.7);
		}
		blob(13, -6, 2.8, 4.4, '#8f4f3a');
	},
	snag() {
		poly(
			[
				[-13, 0],
				[13, 0],
				[15, -8],
				[-15, -8]
			],
			'#ecd09a'
		);
		box(-16, -11.5, 32, 7.5, 3.6, '#a4522e');
		poly(
			[
				[-12, -9],
				[-8, -11],
				[-4, -7],
				[0, -11],
				[4, -7],
				[8, -11],
				[12, -8],
				[12, -6],
				[8, -9],
				[4, -5],
				[0, -9],
				[-4, -5],
				[-8, -9],
				[-12, -7]
			],
			'#e23b1f'
		);
		poly(
			[
				[-13, 0],
				[13, 0],
				[15, -4.6],
				[-15, -4.6]
			],
			'#fff1cf'
		);
	},
	lam() {
		box(-10, -15, 20, 16, 2.5, '#4e2a1c');
		box(-10, -15, 20, 5, 2.5, '#6b3c28');
		box(-10, -8, 20, 2.4, 0, '#e4574b');
		for (let i = 0; i < 16; i++)
			box(-9 + ((i * 7) % 18), -14 + ((i * 5) % 13), 2.4, 1, 0.5, '#fff6e3');
	},
	melon() {
		g.beginPath();
		g.arc(0, -14, 16, 0, Math.PI);
		g.closePath();
		fill('#2f8f4e');
		g.beginPath();
		g.arc(0, -14, 13.4, 0, Math.PI);
		g.closePath();
		fill('#f2f5d0');
		g.beginPath();
		g.arc(0, -14, 11.8, 0, Math.PI);
		g.closePath();
		fill('#ee4c4c');
		for (const [x, y] of [
			[-6, -11],
			[0, -9],
			[6, -11],
			[-2, -5],
			[3, -5]
		])
			blob(x, y, 1, 1.7, '#1c1a17');
	},
	pav() {
		blob(0, -1, 25, 5, '#cfe3e6');
		blob(0, -2.4, 23, 4, '#fff');
		box(-20, -14, 40, 12, 6, '#f3dcae');
		box(-20, -15, 40, 8, 5, '#fff3d8');
		g.beginPath();
		for (let i = 0; i < 6; i++) g.arc(-15 + i * 6, -15, 5, Math.PI, 0);
		g.closePath();
		fill('#fff');
		for (const [x, y, c] of [
			[-13, -19, '#e2231a'],
			[-6, -21, '#4aa564'],
			[1, -21, '#e2231a'],
			[8, -20, '#4a3a86'],
			[14, -18, '#e2231a'],
			[-2, -17, '#4a3a86']
		] as const) {
			blob(x, y, 3.3, 3, c);
			blob(x - 1, y - 1, 1, 0.8, 'rgb(255 255 255 / .6)');
		}
	},
	pie() {
		poly(
			[
				[-13.5, -8],
				[13.5, -8],
				[10, 1],
				[-10, 1]
			],
			'#b9c0bd'
		);
		for (let x = -9; x < 11; x += 4.5) box(x - 0.7, -6.5, 1.5, 6.5, 0.4, '#dfe3df');
		blob(0, -8.4, 14.6, 4.4, '#c27a30');
		blob(0, -9.2, 11.8, 3.3, '#eeb25f');
		blob(0.5, -11.4, 6, 2.8, '#e0321c');
		blob(-1, -12.4, 2, 0.8, '#ff8a70');
	},
	bun() {
		box(-15.5, -9.5, 31, 10.5, 5, '#c98843');
		box(-14, -13.5, 28, 7.5, 3.6, '#f592b3');
		for (let i = 0; i < 13; i++)
			box(-11.5 + ((i * 7) % 23), -13 + ((i * 3) % 5), 2.6, 1.1, 0.5, '#fffaf0');
	},
	sushi() {
		[-12, 0, 12].forEach((x, i) => {
			blob(x, -5.6, 6.6, 6.5, '#22302a');
			blob(x, -5.6, 5, 4.9, '#fffaf0');
			blob(x, -5.6, 2.5, 2.4, ['#f5793b', '#79b04a', '#f5793b'][i]);
		});
	},
	banh() {
		box(-17, -7.5, 34, 8.5, 4, '#c27a30');
		for (let x = -14, i = 0; x < 15; x += 5.6, i++)
			at(
				x,
				-8.4,
				() => box(-3.6, -1.8, 7.4, 3.8, 0.6, ['#5aa84f', '#f28a2e', '#fffaf0'][i % 3]),
				i % 2 ? 0.5 : -0.4
			);
		box(-17, -15.5, 34, 7.5, 4, '#e8ac55');
		for (const x of [-9, -1, 7]) at(x, -12, () => box(-3, -0.9, 6, 1.8, 0.8, '#fbdc9a'), -0.6);
	},
	mango() {
		poly(
			[
				[-13, -5],
				[-11.5, -10],
				[-6, -13.5],
				[1, -14],
				[7, -12],
				[12, -8],
				[13.5, -4],
				[11, 0],
				[5, 1.5],
				[-4, 1.5],
				[-10, -0.5]
			],
			'#fbb022'
		);
		pen.pass = 0;
		for (const [a, b, c] of [
			[9.5, 5.4, 0.3],
			[7, 4, 0.3],
			[4.5, 2.6, 0.3]
		])
			blob(-4, -5, a * 0.8, b, `rgb(226 62 42 / ${c})`, -0.25);
		blob(6.5, -5, 5, 3.4, 'rgb(120 160 50 / .4)', 0.5);
		blob(2, -11, 4.6, 1.3, 'rgb(255 248 205 / .8)', 0.1);
		pen.pass = 2;
		box(-0.5, -17, 2.2, 4.4, 0.4, '#6b4526');
		poly(
			[
				[0.5, -15],
				[-5, -19.5],
				[-13, -18],
				[-7, -14.5]
			],
			'#4f9a4b'
		);
	},
	pine() {
		for (const [r, l] of [
			[-0.75, 10],
			[0.75, 10],
			[-0.38, 13],
			[0.38, 13],
			[0, 14.5]
		])
			at(
				0,
				-18,
				() =>
					poly(
						[
							[-2.8, 1],
							[2.8, 1],
							[0, -l]
						],
						r > 0 ? '#3f8a4a' : '#57a657'
					),
				r
			);
		blob(0, -9.5, 9.6, 10.6, '#e39a22');
		for (let y = -16, i = 0; y < 0; y += 4.6, i++)
			for (let x = i % 2 ? -4.6 : -6.9; x < 7.5; x += 4.6)
				if (Math.hypot(x / 8.5, (y + 9.5) / 9.5) < 0.95)
					at(x, y, () => box(-1.7, -1.7, 3.4, 3.4, 0, '#ffd05c'), 0.785);
	},
	icy() {
		at(
			1,
			-6,
			() => {
				box(9, -2, 9, 4, 1.6, '#e6c48c');
				box(-15, -6, 25, 12, 5, '#ef3f6b');
				box(-6, -6, 16, 12, 1, '#ffc93c');
				box(2.5, -6, 8, 12, 1, '#35b0a7');
				pen.pass = 0;
				blob(-8, -3, 3.5, 1.2, 'rgb(255 255 255 / .6)');
				pen.pass = 2;
			},
			-0.06
		);
	},
	avo() {
		box(-13.5, -6.5, 27, 7.5, 2, '#a8652b');
		box(-13.5, -7.5, 27, 4.5, 2, '#e2ad68');
		for (const [x, y, a] of [
			[-7, -8.6, 6],
			[1, -9.4, 6.5],
			[7.5, -8.4, 5]
		])
			blob(x, y, a, 2.9, '#97c24e');
		for (const x of [-7, 2, 8]) blob(x, -11, 2.3, 2.2, '#e2321f');
		for (const [x, y] of [
			[-2.6, -11.2],
			[5.4, -10.4],
			[-10.6, -9.6]
		])
			box(x - 1.2, y - 1, 2.6, 2.2, 0, '#fffdf6');
	},
	chook() {
		blob(0, -1, 23, 4.6, '#cfe3e6');
		blob(0, -2, 21, 3.6, '#fff');
		for (const x of [-16, -10, 12, 17]) blob(x, -4, 4, 3, '#6da84f');
		blob(-1, -11, 16, 9.4, '#b9641f');
		blob(-3, -13, 12, 6.4, '#dc8c36');
		pen.pass = 0;
		blob(-6, -15.6, 5, 1.7, 'rgb(255 226 160 / .7)');
		pen.pass = 2;
		for (const [x, y, r] of [
			[8, -9, -0.5],
			[4, -6, -0.12]
		])
			at(
				x,
				y,
				() => {
					blob(3, 0, 7.6, 4.8, '#cf7a2a');
					box(8, -1.5, 8, 3, 1, '#f3e2c2');
					poly(
						[
							[13, -3],
							[18, -4],
							[16.5, -1.5],
							[19, 0],
							[16.5, 1.5],
							[18, 4],
							[13, 3]
						],
						'#fffaf0'
					);
				},
				r
			);
	},
	keys() {
		g.translate(0, -2);
		g.beginPath();
		g.arc(-6, -6, 5, 0, TAU);
		line('#8c9795', 2);
		at(
			-3,
			-5,
			() => {
				box(0, -2, 13, 3.6, 0.6, '#e0b23f');
				poly(
					[
						[5, 1],
						[7, 4],
						[9, 1],
						[11, 4],
						[13, 1]
					],
					'#e0b23f'
				);
			},
			0.28
		);
		at(-7, -3, () => box(-11, -3.5, 11, 7.5, 2.5, '#2b2527'), -0.35);
		at(-7, -3, () => blob(-6, 0, 1.6, 1.6, '#e2321f'), -0.35);
	},
	stick() {
		box(-11, -3.6, 22, 3.8, 1.7, '#e6c48c');
		box(-11, -3.6, 6, 3.8, 1.7, '#f08a9e');
	},
	...LOCAL_SPRITE,
	thong() {
		box(-16, -5, 32, 6, 3, '#1f6d80');
		box(-16, -7, 32, 5, 2.6, '#38a3b8');
		poly(
			[
				[-4, -6],
				[2, -14],
				[6, -15],
				[12, -6],
				[9, -6],
				[5, -11],
				[2, -10],
				[-1, -6]
			],
			'#ffc46b'
		);
	}
};
/**
 * Each one's cut out once and kept as a picture, until the light or the screen changes, so a rug
 * full of lunch costs nothing to draw. By size too: the pile on the start card is far bigger.
 */
let plates: Record<string, HTMLCanvasElement> = {};
export const clearPlates = () => void (plates = {});
const PLATE_W = 64;
const PLATE_H = 48;

function plate(kind: FoodId): HTMLCanvasElement {
	let k = Math.max(2, game.scale * density() * 1.2);
	if (game.mode === 'menu') {
		// As big as it's being drawn, in steps, so a sway doesn't cut another.
		const m = g.getTransform();
		k = Math.max(k, Math.ceil(Math.hypot(m.a, m.b) * 1.1 * 2) / 2);
	}
	const kept = plates[`${kind} ${k}`];
	if (kept) return kept;
	// The border's edges come out hard, so it's cut at twice the size and shrunk to smooth them.
	return (plates[`${kind} ${k}`] = shrunk(
		cut(kind, Math.min(k * 2, Math.max(k, 12))),
		PLATE_W * k,
		PLATE_H * k
	));
}

function shrunk(big: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
	const c = document.createElement('canvas');
	c.width = Math.round(w);
	c.height = Math.round(h);
	const x = c.getContext('2d') as CanvasRenderingContext2D;
	x.imageSmoothingQuality = 'high';
	x.drawImage(big, 0, 0, c.width, c.height);
	return c;
}

function cut(kind: FoodId, k: number): HTMLCanvasElement {
	const c = document.createElement('canvas');
	c.width = PLATE_W * k;
	c.height = PLATE_H * k;
	onCanvas(c, () => {
		g.scale(k, k);
		g.translate(PLATE_W / 2, PLATE_H - 10);
		g.lineCap = 'round';
		Object.assign(pen, { boil: 0, soft: 0.7, lift: 0.72 });
		inked(kind.length * 31 + kind.charCodeAt(0), SPRITE[kind]);
		texture(c, k * 0.7, 0.45);
	});
	return sticker(c, k);
}

/** Anything worth stealing keeps a white border where it was cut out, so it stands out on any rug. */
function sticker(c: HTMLCanvasElement, k: number): HTMLCanvasElement {
	const edge = document.createElement('canvas');
	const out = document.createElement('canvas');
	edge.width = out.width = c.width;
	edge.height = out.height = c.height;
	const e = edge.getContext('2d') as CanvasRenderingContext2D;
	const o = out.getContext('2d') as CanvasRenderingContext2D;
	for (let i = 0; i < 16; i++)
		e.drawImage(c, Math.cos((i / 16) * TAU) * 1.5 * k, Math.sin((i / 16) * TAU) * 1.5 * k);
	for (let i = 0; i < 2; i++) e.drawImage(edge, 0, 0);
	e.globalCompositeOperation = 'source-in';
	e.fillStyle = '#fffaf0';
	e.fillRect(0, 0, c.width, c.height);
	o.shadowColor = P.drop;
	o.shadowOffsetX = -1.1 * k;
	o.shadowOffsetY = 1.4 * k;
	o.shadowBlur = 1.2 * k;
	o.drawImage(edge, 0, 0);
	o.shadowColor = 'transparent';
	o.drawImage(c, 0, 0);
	return out;
}

export function food(kind: FoodId, x: number, y: number, r = 0, s = 1) {
	const c = plate(kind);
	at(x, y, () => g.drawImage(c, -PLATE_W / 2, -PLATE_H + 10, PLATE_W, PLATE_H), r, s);
}
