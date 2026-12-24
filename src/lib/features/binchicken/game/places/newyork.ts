import { SKIN, drawSquirrel, wheel } from '../passersby.js';
import { flat, hedge, leaves, lit, pace, path, sky, tower, tree, tufts, up } from '../scenery.js';
import { P, at, blob, box, fill, g, line, poly, shade } from '../scissors.js';
import { show } from '../stage.js';
import { W, mix } from '../state.js';
import { crookList, pinching } from '../trouble.js';
import type { Place } from '../types.js';

/** Where the windows are, so they can come and go after dark. */
let lights: [number, number, number, number][] = [];

export const newyork: Place = {
	layout: 1,
	flip: true,
	lamps: 'posts',
	bin: 'wire',
	pack: 'crown',
	props: ['mitt', 'coffee', 'chess'],
	focus: 197,
	day: {
		sky: ['#8fbfd6', '#b0d0d8', '#d8dfcd', '#f8e8c4'],
		city: ['#a9b4c0', '#8d9bab', '#c9b9a8', '#b08a78'],
		sea: ['#a3c9cf', '#7fb0bd', '#6399aa', '#4e8496'],
		fall: ['#e8923a', '#d9632f', '#f2bb4c', '#b8472e'],
		grass: ['#c3c777', '#b1b868', '#9fa85b', '#8d984f'],
		tuft: ['#7a853f', '#dcd98c'],
		pathc: ['#d6cab8', '#b5a893'],
		rugs: [
			['#d9483b', '#fff3dc'],
			['#3f6b8f', '#f4e6ca'],
			['#e9a43f', '#f8e8c2'],
			['#6f8a5a', '#efe2c4']
		]
	},
	dusk: {
		sky: ['#12203c', '#24405f', '#6a6070', '#e8a050'],
		city: ['#34405e', '#28334f', '#46435a', '#3a3650'],
		sea: ['#7a7080', '#4f5f7a', '#3a4c6a', '#2a3a56'],
		fall: ['#a3562e', '#8a3f2c', '#b57a3a', '#6d2f2a'],
		pathc: ['#6a6468', '#504b52'],
		grass: ['#666a4a', '#5a5e42', '#4e523a', '#424632']
	},
	cuts: {
		row: [
			40,
			26,
			20,
			20,
			() => {
				poly(
					[
						[-15, -4],
						[15, -4],
						[10, 2],
						[-10, 2]
					],
					'#4f8f5a'
				);
				box(-5, -13, 6, 9, 1.5, '#e8604c');
				blob(-2, -16, 3, 3, SKIN);
				at(0, -8, () => box(-1, 0, 2, 15, 0.3, '#a97c55'), -0.8);
			}
		],
		cabby: [
			40,
			20,
			20,
			16,
			() => {
				poly(
					[
						[-9, -7],
						[-6, -13],
						[6, -13],
						[11, -7]
					],
					'#f2b21f'
				);
				box(-4.5, -12, 9, 5, 0.6, lit('#cfe3e6'));
				box(-17, -8, 34, 7, 2, '#ffc93c');
				box(-17, -5, 34, 1.6, 0, '#33302f');
				box(-3, -16, 6, 3, 0.5, '#fffdf6');
				for (const x of [-10, 10]) blob(x, 0, 3.2, 3.2, '#33302f');
				blob(16, -5, 1.3, 1.3, '#fff3b0');
			}
		],
		cart: [
			90,
			96,
			45,
			88,
			() => {
				for (const x of [-18, 18]) wheel(x, -7, 8);
				box(-28, -36, 56, 26, 2, '#d5dcde');
				box(-28, -28, 56, 8, 0, '#e8472a');
				box(-30, -39, 60, 5, 1, '#aab4b8');
				box(-22, -47, 14, 9, 1, '#8a949a');
				for (const x of [-4, 3, 10]) box(x, -43, 5, 4.5, 1.5, '#b5482e');
				box(18, -48, 4, 9, 1, '#ffd02e');
				box(24, -48, 4, 9, 1, '#e2321f');
				box(-1.2, -74, 2.4, 36, 0.4, '#8a8f8c');
				for (let i = 0; i < 6; i++) {
					const u = -36 + i * 12;
					poly(
						[
							[u, -62],
							[u + 12, -62],
							[(u + 12) * 0.1, -80],
							[u * 0.1, -80]
						],
						i % 2 ? '#fff3dc' : '#4f8f5a'
					);
				}
			}
		]
	},
	back(k) {
		sky(k, 148, 22);
		up(k, [[122, 6, 0.6]]);
		const c = P.city,
			w1 = P.night ? 0 : 1;
		lights = [];
		const b = (x: number, w: number, h: number, i: number, on = 1) => {
			tower(x, 106, w, h, c[i], w1 && on);
			if (on) lights.push([x, 106 - h, w, h]);
		};
		for (const [x, w, h, i] of [
			[-6, 22, 56, 0],
			[14, 18, 72, 1],
			[34, 24, 50, 2],
			[56, 16, 78, 0],
			[74, 22, 60, 1],
			[96, 18, 84, 3],
			[116, 20, 54, 0],
			[134, 22, 74, 1],
			[156, 17, 52, 2],
			[222, 20, 60, 1],
			[240, 16, 86, 0],
			[262, 22, 52, 2],
			[282, 18, 76, 1],
			[302, 24, 58, 3],
			[326, 16, 82, 0],
			[344, 22, 54, 1],
			[366, 24, 70, 2]
		])
			b(x, w, h, i);
		b(172, 50, 40, 2, 0);
		b(179, 36, 70, 2, 0);
		b(186, 22, 92, 2);
		box(190, 6, 14, 9, 0.5, c[2]);
		poly(
			[
				[193, 7],
				[201, 7],
				[198, -6],
				[196, -6]
			],
			c[1]
		);
		g.beginPath();
		g.moveTo(197, -5);
		g.lineTo(197, -16);
		line(c[1], 2); // the one with the spire
		at(248, 20, () => {
			for (const [r, q] of [
				[11, 0],
				[7.5, 2],
				[4, 0]
			]) {
				g.beginPath();
				g.moveTo(-r, 1);
				g.quadraticCurveTo(-r, -r * 1.6, 0, -r * 2);
				g.quadraticCurveTo(r, -r * 1.6, r, 1);
				g.closePath();
				fill(c[q]);
			}
		});
		box(k.x0 - 9, 100, k.w + 18, 10, 0, P.night ? '#33313c' : '#8a857f');
	},
	/* After dark somebody's always just getting home */
	live(t) {
		if (P.night)
			for (const [x, y, w, h] of lights)
				for (let v = y + 5; v < y + h - 6; v += 6)
					for (let u = x + 3; u < x + w - 3; u += 5) {
						const n = ((u * 13.7 + v * 7.3) | 0) % 17,
							on = n < 9 || (n < 13 && Math.sin(t * 0.35 + n * 3 + u) > 0);
						g.fillStyle = on ? (n % 3 ? '#ffcf87' : '#ffe9b8') : 'rgb(20 24 40 / .5)';
						g.fillRect(u, v, 2.4, 3.2);
					}
		for (let i = 0; i < 5; i++) {
			const x = ((t * (26 + (i % 2) * 5) + i * 102) % 510) - 60;
			show('cabby', i % 2 ? W - x : x, 108 - (i % 2) * 3, 0, i % 2 ? -0.62 : 0.62, 0.62);
		}
	},
	front(k) {
		const [a, , , e] = P.fall;
		hedge(k, 112, e, 7, 126);
		hedge(k, 116, a, 8, 126);
		k.strip(119, k.wave(11, 24, 3), P.sea[1], 140);
		k.strip(127, k.wave(4, 28, 3), P.sea[2], 144);
	},
	near(t) {
		const [x, f] = pace(t, 6, 100, 290, 70);
		flat(() => {
			g.fillStyle = 'rgb(20 40 50 / .2)';
			g.fillRect(x - 12, 132, 24, 2);
		});
		show('row', x, 131 + Math.sin(t * 1.5) * 0.6, 0, f, 1);
	},
	lip(k) {
		const [a, b, d, e] = P.fall,
			s = P.night ? '#a89a94' : '#f3e4c8';
		g.beginPath();
		g.moveTo(124, 146);
		g.lineTo(124, 128);
		g.quadraticCurveTo(190, 98, 256, 128);
		g.lineTo(256, 146);
		g.lineTo(230, 146);
		g.quadraticCurveTo(190, 108, 150, 146);
		g.closePath();
		fill(s);
		g.beginPath();
		g.moveTo(120, 126);
		g.quadraticCurveTo(190, 92, 260, 126);
		line(s, 3.4);
		for (let i = 0; i < 9; i++) {
			const u = 0.08 + i * 0.105,
				x = mix(120, 260, u);
			box(x - 1.2, 126 - 68 * u * (1 - u), 2.4, 8, 0.3, s);
		}
		hedge({ ...k, x1: 118 }, 139, b, 8, 148);
		hedge({ ...k, x0: 272 }, 139, b, 8, 148);
		tree(54, 145, 1.7, e, b);
		tree(100, 145, 1.15, a, d);
		tree(284, 145, 1.25, b, a);
		tree(336, 145, 1.7, a, d);
	},
	decor(k) {
		path(k, 390, 30, P.pathc[0], P.pathc[1]);
		tufts(k, 26);
		leaves(k, 60, P.fall);
	},
	step(s, dt) {
		pinching(s, dt, {
			from: 'rugs',
			many: 4,
			speed: 84,
			shy: 0,
			eats: 0.45,
			patience: 99,
			rest: 1.2
		});
	},
	list(s, t, list) {
		crookList(s, t, list, drawSquirrel);
		list.push([
			218,
			() => {
				shade(208, 218, 26, 8, 40);
				show('cart', 208, 218, 0, 0.92);
				flat(() => {
					for (let i = 0; i < 3; i++) {
						const u = (t * 0.5 + i / 3) % 1;
						blob(
							194 + Math.sin(u * 7 + i) * 3,
							172 - u * 24,
							2 + u * 4,
							2 + u * 3,
							`rgb(255 255 255 / ${(0.4 * (1 - u)).toFixed(2)})`
						);
					}
				});
			}
		]);
	},
	bed: 'crowd',
	calls: [
		['taxi', 5],
		['jazz', 9]
	]
};
