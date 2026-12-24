import { drawPigeon } from '../passersby.js';
import {
	daisies,
	flat,
	halo,
	hedge,
	lit,
	pace,
	path,
	scatter,
	sky,
	tufts,
	up
} from '../scenery.js';
import { P, at, blob, box, fill, g, inked, line, pen, poly } from '../scissors.js';
import { show } from '../stage.js';
import { calm, game } from '../state.js';
import { crookList, pinching } from '../trouble.js';
import type { Place } from '../types.js';

export const paris: Place = {
	sill: 11,
	layout: 1,
	lamps: 'posts',
	bin: 'hoop',
	pack: 'beret',
	props: ['wine', 'flute', 'easel'],
	focus: 190,
	day: {
		sky: ['#a8bfd9', '#c5cbdc', '#e8d5d2', '#fbe6cf'],
		iron: ['#9a7458', '#7d5c48'],
		roof: ['#7f8ea3', '#66758c'],
		stone: '#f3e4c8',
		grass: ['#b9c983', '#a7ba73', '#95aa65', '#839958'],
		tuft: ['#6d8449', '#d5de9c'],
		leaf: ['#7ba05e', '#5d854d'],
		pathc: ['#ecd9b4', '#d3bb91'],
		sea: ['#a5cdd0', '#86b9c4', '#6aa0b0', '#5a8a9c'],
		rugs: [
			['#4f6fa3', '#fff3dc'],
			['#d9483b', '#fff3dc'],
			['#8f9a6b', '#f4e6ca'],
			['#c47a86', '#fbe9dc']
		]
	},
	dusk: {
		sky: ['#1d2a52', '#37457a', '#6f6a98', '#d9a0a0'],
		moon: '#f8f0dc',
		iron: ['#8a6a48', '#6a4f3c'],
		roof: ['#3a4468', '#2c3656'],
		stone: '#a090a0',
		leaf: ['#3f5a50', '#2f463f'],
		pathc: ['#8a7f88', '#6a6270'],
		sea: ['#6a7aa0', '#4f6290', '#3c4e7c', '#2c3c66'],
		grass: ['#586a5c', '#4d5e52', '#425247', '#38463d'],
		rugs: [
			['#3f5684', '#a39c9c'],
			['#94443f', '#a89c94'],
			['#6b7558', '#a39c8c'],
			['#8a5a6a', '#a89a9a']
		]
	},
	cuts: {
		balloon: [
			44,
			62,
			22,
			26,
			() => {
				blob(0, 0, 18, 20, '#e8604c');
				for (const [a, c] of [
					[12, '#ffc93c'],
					[5, '#fff3dc']
				] as const)
					blob(0, 0, a, 20, c);
				box(-15, -2, 30, 4, 1, '#4f6fa3');
				poly(
					[
						[-7, 18],
						[7, 18],
						[4, 23],
						[-4, 23]
					],
					'#e8604c'
				);
				g.beginPath();
				g.moveTo(-5, 22);
				g.lineTo(-4, 29);
				g.moveTo(5, 22);
				g.lineTo(4, 29);
				line('#8f6543', 0.8);
				box(-5, 28, 10, 7, 1.4, '#a9713a');
			}
		],
		boat: [
			24,
			28,
			12,
			23,
			() => {
				poly(
					[
						[-9, -3],
						[9, -3],
						[6, 2],
						[-6, 2]
					],
					'#a9713a'
				);
				box(-0.5, -19, 1.2, 16, 0.2, '#5a4132');
				poly(
					[
						[1.4, -4],
						[1.4, -19],
						[9, -4]
					],
					'#fffdf6'
				);
				poly(
					[
						[-1.4, -4],
						[-1.4, -15],
						[-7, -4]
					],
					'#e8604c'
				);
			}
		],
		pony: [
			22,
			26,
			11,
			22,
			() => {
				box(-0.7, -22, 1.5, 24, 0.2, '#ffd98a');
				poly(
					[
						[-8, -10],
						[4, -11],
						[6, -17],
						[10, -15],
						[8, -11],
						[5, -5],
						[-7, -5]
					],
					'#fffdf6'
				);
				for (const x of [-6, 3]) box(x, -6, 2, 6, 0.4, '#fffdf6');
				poly(
					[
						[3, -11],
						[5, -18],
						[7, -17],
						[5, -10]
					],
					'#e8604c'
				);
				poly(
					[
						[-8, -10],
						[-11, -4],
						[-8, -6]
					],
					'#e8604c'
				);
				box(-3, -12, 5, 3, 0.6, '#4f6fa3');
			}
		]
	},
	back(k) {
		sky(k, 262, 28);
		up(k, [
			[118, 14, 0.9],
			[290, 4, 0.6]
		]);
		const house = (x: number, w: number, h: number) => {
			box(x, 128 - h, w, h, 0, P.stone);
			poly(
				[
					[x - 1.5, 129 - h],
					[x + w + 1.5, 129 - h],
					[x + w - 3, 116 - h],
					[x + 3, 116 - h]
				],
				P.roof[(x | 0) % 2]
			);
			box(x + w * 0.65, 110 - h, 5, 9, 0.3, '#c4765c');
			const keep = pen.lift;
			pen.lift = 0.4;
			for (let v = 134 - h; v < 118; v += 12)
				for (let u = x + 4; u < x + w - 5; u += 9) box(u, v, 4.5, 7.5, 0.3, lit('#7f8ea3'));
			pen.lift = keep;
		};
		house(8, 34, 48);
		house(42, 30, 42);
		house(72, 36, 50);
		house(108, 30, 40);
		house(258, 32, 42);
		house(290, 36, 52);
		house(326, 30, 44);
		house(356, 38, 48);
	},
	live(t) {
		const [x] = pace(t, 4, 104, 282, 40);
		show('balloon', x, 34 + Math.sin(t * 0.7) * 5, Math.sin(t * 0.8) * 0.05, 0.62);
	},
	front(k) {
		at(190, 134, () => {
			const [a, b] = P.iron;
			if (P.night) halo(0, -60, 90, 0.4);
			g.beginPath();
			g.moveTo(-40, 0);
			g.quadraticCurveTo(-13, -44, -4, -112);
			g.lineTo(4, -112);
			g.quadraticCurveTo(13, -44, 40, 0);
			g.lineTo(24, 0);
			g.quadraticCurveTo(18, -23, 0, -23);
			g.quadraticCurveTo(-18, -23, -24, 0);
			g.closePath();
			fill(a);
			flat(() => {
				g.beginPath();
				for (let i = 0; i < 9; i++) {
					const y = -28 - i * 9,
						u = 23 * Math.exp(y / 48) + 1.5,
						v = 23 * Math.exp((y - 9) / 48) + 1.5;
					g.moveTo(-u, y);
					g.lineTo(v, y - 9);
					g.moveTo(u, y);
					g.lineTo(-v, y - 9);
				}
				line(P.night ? 'rgb(255 214 140 / .8)' : 'rgb(255 244 220 / .6)', 1.1);
			});
			box(-25, -33, 50, 6, 0.6, b);
			box(-14, -62, 28, 5, 0.6, b);
			box(-6, -114, 12, 5, 0.6, b);
			poly(
				[
					[-3, -113],
					[3, -113],
					[0.8, -130],
					[-0.8, -130]
				],
				a
			);
		});
		hedge(k, 128, P.leaf[1], 8, 142);
		for (const x of [26, 58, 90, 240, 342, 372])
			at(x, 141, () => {
				box(-1.8, -16, 3.6, 16, 0.4, '#7a5238');
				box(-14, -38, 28, 25, 5, P.leaf[0]);
				box(-9, -34, 9, 8, 2, P.leaf[1]);
			});
		k.strip(136, () => 0, P.pathc[0], 146);
		blob(131, 141, 42, 8, P.pathc[1]);
		blob(131, 140.5, 38, 6.4, P.sea[1]);
	},
	near(t) {
		/* The carousel, and the round pond with its toy boats */
		const a = calm ? 0.4 : t * 0.55;
		at(292, 140, () => {
			flat(() => blob(0, 1, 30, 4, 'rgb(40 30 30 / .25)'));
			g.fillStyle = '#e8604c';
			g.fillRect(-28, -4, 56, 5);
			g.fillStyle = '#ffd98a';
			g.fillRect(-28, -5.5, 56, 2);
		});
		const ponies = Array.from({ length: 6 }, (_, i) => a + i * 1.0472);
		const pony = (q: number) =>
			show(
				'pony',
				292 + Math.cos(q) * 22,
				134 + Math.sin(q) * 2.5 + Math.sin(q * 3 + t * 3) * 2.2,
				0,
				Math.sin(q) > 0 ? -0.82 : 0.82,
				0.82
			);
		ponies.filter((q) => Math.sin(q) <= 0).forEach(pony);
		g.fillStyle = '#ffd98a';
		g.fillRect(289, 104, 6, 32);
		ponies.filter((q) => Math.sin(q) > 0).forEach(pony);
		pen.px = game.scale * 2;
		inked(62, () => {
			for (let i = 0; i < 8; i++) {
				const u = -30 + i * 7.5;
				poly(
					[
						[292 + u, 112],
						[299.5 + u, 112],
						[292 + (u + 7.5) * 0.12, 92],
						[292 + u * 0.12, 92]
					],
					(i + ((a * 2) | 0)) % 2 ? '#fff3dc' : '#4f6fa3'
				);
			}
			g.beginPath();
			g.moveTo(261, 111);
			for (let i = 0; i < 8; i++) g.arc(265.5 + i * 7.6, 111, 3.8, Math.PI, 0, true);
			g.closePath();
			fill('#e8604c');
			poly(
				[
					[292, 80],
					[303, 84],
					[292, 88]
				],
				'#e8604c'
			);
			box(291.2, 80, 1.7, 13, 0.2, '#5a4132');
		});
		for (let i = 0; i < 2; i++) {
			const [x, f] = pace(t, 6 + i * 3, 104, 158, i * 40);
			show(
				'boat',
				x,
				139 + i * 3 + Math.sin(t * 1.6 + i) * 0.7,
				Math.sin(t * 1.2 + i) * 0.08,
				f * 0.9,
				0.9
			);
		}
	},
	decor(k) {
		path(k, 390, 30, P.pathc[0], P.pathc[1]);
		tufts(k, 24);
		daisies(k, 9);
		scatter(
			k,
			12,
			(x, y) => {
				at(x, y, () => {
					box(-0.8, -9, 1.6, 9, 0.3, '#5d854d');
					poly(
						[
							[-3.5, -9],
							[-4, -15],
							[-1.5, -12.5],
							[0, -16],
							[1.5, -12.5],
							[4, -15],
							[3.5, -9]
						],
						(x | 0) % 2 ? '#e2321f' : '#ffc93c'
					);
				});
			},
			27
		);
	},
	step(s, dt) {
		pinching(s, dt, {
			from: 'rugs',
			flies: true,
			many: 5,
			speed: 62,
			shy: 46,
			eats: 1.7,
			patience: 99,
			rest: 1
		});
	},
	list(s, t, list) {
		crookList(s, t, list, drawPigeon);
	},
	bed: 'crowd',
	calls: [
		['accordion', 6],
		['coo', 4]
	]
};
