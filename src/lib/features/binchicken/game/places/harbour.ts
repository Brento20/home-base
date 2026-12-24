import { gulls, lit, pace, pass1, sky, tower, up } from '../scenery.js';
import { P, box, fill, g, line, pen, poly } from '../scissors.js';
import { show } from '../stage.js';
import { W, mix } from '../state.js';
import type { Place } from '../types.js';

export const harbour: Place = {
	lamps: 'paper',
	bin: 'green',
	pack: 'visor',
	props: ['esky', 'hat', 'bottle'],
	day: {},
	dusk: {},
	cuts: {
		ferry: [
			92,
			52,
			46,
			42,
			() => {
				box(-28, -19, 56, 12, 1.5, P.cloud === '#7a4a5e' ? '#d9b39a' : '#fdf3df');
				box(-17, -28, 34, 10, 1.5, P.night ? '#c79f8c' : '#fdf3df');
				box(5, -37, 9, 11, 1, '#d9673f');
				for (let i = -23; i < 23; i += 8) box(i, -16, 5, 5, 0.5, lit('#6a9aa0'));
				for (let i = -13; i < 13; i += 8) box(i, -25, 5, 4, 0.5, lit('#6a9aa0'));
				poly(
					[
						[-42, -7],
						[42, -7],
						[32, 7],
						[-32, 7]
					],
					P.night ? '#8d4a45' : '#cf6b48'
				);
				box(-37, -5, 74, 2.4, 0, '#ffd98a');
			}
		],
		train: [
			70,
			12,
			35,
			9,
			() => {
				for (let i = -3; i < 3; i++) {
					box(i * 11, -6, 10.4, 6.5, 1, '#d5dcde');
					box(i * 11 + 1.5, -5, 7.4, 2.4, 0.2, lit('#3f5a6a'));
				}
				box(30, -6, 3.5, 6.5, 0.6, '#ffc93c');
			}
		]
	},
	back(k) {
		sky(k, 288, 32);
		up(k, [
			[196, 10, 0.9],
			[28, 24, 0.8]
		]);
		k.strip(56, (x) => -7 * Math.sin(x * 0.04 + 1) - 3 * Math.sin(x * 0.11), P.shore[0], 90);
		const c = P.night ? '#6a4658' : '#d9b79c';
		for (const [x, w, h] of [
			[262, 9, 18],
			[273, 7, 27],
			[282, 10, 15],
			[294, 8, 24],
			[34, 8, 15],
			[44, 6, 20]
		])
			tower(x, 64, w, h, c);
		k.strip(64, (x) => -5 * Math.sin(x * 0.055), P.shore[1], 90);
		g.beginPath();
		g.moveTo(62, 62);
		g.quadraticCurveTo(150, -28, 238, 62);
		line(P.bridge, 5.4);
		g.beginPath();
		g.moveTo(66, 58);
		g.quadraticCurveTo(150, -14, 234, 58);
		line(P.bridge, 2);
		for (let i = 0; i <= 11; i++) {
			const t = 0.08 + i * 0.076,
				x = mix(62, 238, t),
				top = 62 - 90 * 2 * t * (1 - t);
			g.beginPath();
			g.moveTo(x, top);
			g.lineTo(x, 52);
			line(P.bridge, 1.9);
		}
		k.strip(74, k.wave(0, 21, 5), P.sea[0], 130);
	},
	live(t) {
		const p = pass1(t, 11, 5);
		if (p !== null) show('train', mix(-20, 330, p), 49);
	},
	front(k) {
		box(42, 48, 216, 6, 1, P.bridge);
		for (const x of [57, 231]) {
			box(x, 28, 13, 40, 1, P.pylon);
			box(x - 1.5, 26, 16, 4, 0.6, P.pylon);
		}
		k.strip(79, k.wave(5, 23, 5), P.sea[0], 112);
		k.strip(87, k.wave(9, 25, 6), P.sea[1], 130);
	},
	near(t) {
		for (const [i, o] of [
			[0, 40],
			[1, 300]
		]) {
			const [x, f] = pace(t, 5 + i * 2, 30, 360, o);
			show(
				'yacht',
				x,
				92 + Math.sin(t * 1.4 + i) * 1.4,
				Math.sin(t * 1.1 + i) * 0.06,
				f * 0.62,
				0.62
			);
		}
		const [x, f] = pace(t, 15, -20, W + 20, 120);
		show('ferry', x, 101 + Math.sin(t * 1.7) * 1.2, Math.sin(t * 1.3) * 0.02, f * 0.86, 0.86);
		gulls(t, 2, 22);
	},
	lip(k) {
		k.strip(100, k.wave(3, 29, 7), P.sea[2], 135);
		k.strip(112, k.wave(15, 33, 7), P.sea[3], 135);
		g.beginPath();
		g.rect(k.x0 - 9, 119, k.w + 18, 20);
		fill(P.wall[1]);
		pen.lift = 0.7;
		for (let x = k.x0 - 6; x < k.x1; x += 27) box(x + k.rnd() * 3, 120.5, 23, 12, 1.5, P.wall[0]);
		pen.lift = 1.7;
	},
	bed: 'water',
	calls: [
		['gull', 5],
		['horn', 13]
	]
};
