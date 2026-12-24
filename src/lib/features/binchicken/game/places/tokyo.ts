import { foodOf } from '../../food.js';
import { play, puff } from '../go.js';
import { SKIN } from '../passersby.js';
import {
	flat,
	hedge,
	lake,
	lit,
	pace,
	pass1,
	puffs,
	scatter,
	sky,
	stars,
	tower,
	tufts
} from '../scenery.js';
import { P, at, blob, box, fill, g, pen, poly } from '../scissors.js';
import { show } from '../stage.js';
import { TAU, W, mix, seeded } from '../state.js';
import type { Place } from '../types.js';

export const tokyo: Place = {
	layout: 0,
	flip: true,
	tarp: true,
	lamps: 'red',
	bin: 'sorted',
	pack: 'blossom',
	props: ['camera', 'sake', 'shoes'],
	focus: 188,
	day: {
		sky: ['#b9d3e2', '#d3dde2', '#f0dde0', '#fdebdf'],
		sun: '#f2604c',
		fuji: ['#7f9cc0', '#fffdf8'],
		pink: ['#f8c3d2', '#f2a5bd', '#fde0e6', '#e98aa8'],
		sea: ['#b9d8dc', '#94c1cb', '#78adb9', '#6298a8'],
		grass: ['#bccb8a', '#abbd7b', '#9aae6d', '#899f60'],
		tuft: ['#728a50', '#d8e0a2'],
		rugs: [
			['#3f7fc0', '#5a98d2'],
			['#2f6fb2', '#4c8bc8'],
			['#4a8bc9', '#69a5da'],
			['#3878ba', '#5593ce']
		],
		bits: ['#c9483f', '#f6e6d0', '#33302f']
	},
	dusk: {
		sky: ['#1a1440', '#3d2266', '#8a3280', '#ee6f8c'],
		sun: '#ffd0a8',
		fuji: ['#3f3a72', '#d9b8d6'],
		pink: ['#c57f9e', '#a56288', '#e3a8bc', '#874a72'],
		sea: ['#6a5490', '#4c4684', '#383a72', '#292e5c'],
		rugs: [
			['#2f4f80', '#3e6296'],
			['#294775', '#37598c'],
			['#355889', '#446b9f'],
			['#2c4c7c', '#3b5e92']
		],
		bits: ['#8f3f3c', '#b7a48f', '#241f20']
	},
	cuts: {
		/* A drift of petals, a hundred little ones rather than a few big */
		heap: [
			56,
			34,
			28,
			28,
			() => {
				const r = seeded(6);
				blob(0, -5, 20, 8, P.pink[3]);
				pen.lift = 0.4;
				for (let i = 0; i < 90; i++) {
					const a = r() * TAU,
						q = Math.sqrt(r()),
						x = Math.cos(a) * q * 21,
						y = -6 + Math.sin(a) * q * 8 - (1 - q) * 9;
					at(
						x,
						y,
						() =>
							poly(
								[
									[-3.2, 0],
									[-1, -2.2],
									[2.4, -1.6],
									[3.2, 0.4],
									[0.4, 2]
								],
								P.pink[i % 3]
							),
						a
					);
				}
			}
		],
		bullet: [
			230,
			20,
			115,
			15,
			() => {
				for (let i = 0; i < 4; i++) box(-108 + i * 46, -11, 45, 11, 1, '#fffdf8');
				g.beginPath();
				g.moveTo(76, -11);
				g.quadraticCurveTo(98, -10, 110, -1);
				g.lineTo(110, 0);
				g.lineTo(76, 0);
				g.closePath();
				fill('#fffdf8');
				box(-108, -4.5, 206, 2.4, 0, '#2f6fb2');
				flat(() => {
					g.fillStyle = lit('#33424a');
					for (let x = -103; x < 74; x += 6) g.fillRect(x, -9, 3.6, 3);
					g.fillRect(82, -9, 8, 3);
				});
			}
		],
		swanboat: [
			44,
			38,
			20,
			30,
			() => {
				poly(
					[
						[-15, -2],
						[14, -2],
						[10, 4],
						[-11, 4]
					],
					'#fffaf0'
				);
				poly(
					[
						[9, -2],
						[10, -14],
						[16, -19],
						[20, -15],
						[16, -12],
						[14, -2]
					],
					'#fffaf0'
				);
				poly(
					[
						[19, -17],
						[25, -14.5],
						[19, -13]
					],
					'#ffb02e'
				);
				blob(16.5, -16, 0.9, 0.9, '#1d1316');
				box(-11, -15, 18, 13, 1.5, '#f592b3');
				for (const x of [-6, 2]) blob(x, -9, 2.8, 2.8, SKIN);
				poly(
					[
						[-14, -14],
						[10, -14],
						[6, -20],
						[-10, -20]
					],
					'#e8609a'
				);
			}
		]
	},
	back(k) {
		sky(k, 236, 34);
		if (P.night)
			stars([
				[150, 2],
				[60, 8],
				[286, 0],
				[330, 16]
			]);
		const [m, s] = P.fuji;
		poly(
			[
				[22, 106],
				[70, 70],
				[98, 40],
				[106, 33],
				[122, 33],
				[130, 40],
				[160, 70],
				[214, 106]
			],
			m
		);
		poly(
			[
				[82, 58],
				[98, 40],
				[106, 33],
				[122, 33],
				[130, 40],
				[147, 58],
				[138, 54],
				[132, 62],
				[124, 53],
				[116, 64],
				[107, 53],
				[98, 62],
				[91, 54]
			],
			s
		);
		for (const [x, w, h] of [
			[156, 13, 30],
			[140, 14, 22],
			[222, 15, 50],
			[239, 19, 36],
			[260, 12, 46],
			[274, 17, 32],
			[208, 12, 28],
			[293, 14, 42],
			[309, 18, 28],
			[330, 13, 38]
		])
			tower(x, 104, w, h, P.night ? '#3a2f62' : '#c3ccd6');
		if (P.night)
			flat(() => {
				for (const [x, y, w, h, c] of [
					[224, 60, 4, 18, '#ff6fa8'],
					[262, 64, 3.5, 14, '#6fe0e8'],
					[295, 68, 4, 16, '#ffd24a'],
					[242, 74, 12, 4, '#6fe0e8'],
					[277, 78, 10, 4, '#ff6fa8']
				] as const) {
					g.globalAlpha = 0.25;
					blob(x + w / 2, y + h / 2, w + 5, h * 0.7 + 4, c);
					g.globalAlpha = 1;
					g.fillStyle = c;
					g.fillRect(x, y, w, h);
				}
			});
		at(190, 108, () => {
			const a = '#e2523a',
				b = '#fff8f0';
			g.beginPath();
			g.moveTo(-24, 0);
			g.quadraticCurveTo(-7, -36, -2.5, -96);
			g.lineTo(2.5, -96);
			g.quadraticCurveTo(7, -36, 24, 0);
			g.lineTo(13, 0);
			g.quadraticCurveTo(0, -24, -13, 0);
			g.closePath();
			fill(a);
			for (const [y, h] of [
				[-32, 7],
				[-56, 7],
				[-78, 6]
			]) {
				const u = 21 * Math.exp(y / 40) + 1.8;
				box(-u, y - h, u * 2, h, 0, b);
			}
			box(-10, -47, 20, 7, 1, b);
			box(-10, -44, 20, 2, 0, lit('#6b7280'));
			poly(
				[
					[-1.6, -95],
					[1.6, -95],
					[0.5, -112],
					[-0.5, -112]
				],
				a
			);
		});
		box(k.x0 - 9, 100, k.w + 18, 4, 0.4, P.night ? '#5a4a78' : '#b9b4b0');
		for (let x = k.x0 + 8; x < k.x1; x += 34)
			box(x, 103, 5, 12, 0.4, P.night ? '#4a3c68' : '#a39e9a');
	},
	live(t) {
		const p = pass1(t, 9, 2.6, 1);
		if (p !== null) show('bullet', mix(-130, W + 130, p), 100.5);
	},
	front(k) {
		lake(k, 108, 128);
	},
	near(t) {
		for (const [i, o] of [
			[0, 30],
			[1, 160]
		]) {
			const [x, f] = pace(t, 6 + i * 2, 112, 268, o);
			show(
				'swanboat',
				x,
				119 + i * 5 + Math.sin(t * 1.5 + i) * 0.9,
				Math.sin(t * 1.2 + i) * 0.04,
				f * 0.74,
				0.74
			);
		}
	},
	lip(k) {
		const [, b, , d] = P.pink;
		hedge(k, 131, d, 9, 142);
		hedge(k, 136, b, 10, 146);
		for (const [x, s, r] of [
			[56, 1, 0.1],
			[336, -1, -0.1]
		])
			at(
				x,
				144,
				() => {
					poly(
						[
							[-7, 0],
							[8, 0],
							[3, -40],
							[10, -84],
							[4, -86],
							[-4, -44]
						],
						'#5a3d3c'
					);
					poly(
						[
							[-1, -48],
							[28, -72],
							[29, -68],
							[2, -40]
						],
						'#5a3d3c'
					);
					for (const [u, v, q, n] of [
						[-22, -90, 24, 1],
						[14, -98, 27, 0],
						[42, -80, 19, 1],
						[30, -66, 13, 0],
						[-34, -72, 17, 0],
						[54, -92, 14, 2],
						[0, -114, 22, 2],
						[-6, -74, 12, 2]
					]) {
						puffs(u, v, q, P.pink[n]);
					}
					flat(() => {
						for (let i = 0; i < 26; i++)
							blob(-34 + ((i * 37) % 92), -118 + ((i * 23) % 60), 1.5, 1.5, P.pink[i % 2 ? 2 : 3]);
					});
				},
				r,
				s,
				1
			);
	},
	decor(k) {
		tufts(k, 26);
		scatter(
			k,
			90,
			(x, y, r, i) =>
				at(
					x,
					y,
					() =>
						poly(
							[
								[-3, 0],
								[-1, -2.2],
								[2.2, -1.5],
								[3, 0.5],
								[0, 2]
							],
							P.pink[i % 3]
						),
					r() * 6
				),
			29
		);
	},
	start(s) {
		s.heaps = [];
		s.heapIn = 1.6;
	},
	step(s, dt) {
		const heaps = s.heaps ?? [];
		s.heapIn = (s.heapIn ?? 0) - dt;
		if (s.heapIn < 0) {
			s.heapIn = 0.8;
			const all = s.loose.filter(
				(o) => o.z < 1 && !heaps.some((h) => h.o === o) && Math.hypot(o.x - s.b.x, o.y - s.b.y) > 80
			);
			const o = all[(s.rnd() * all.length) | 0];
			if (o && heaps.length < 15) heaps.push({ o, k: 0 });
		}
		for (const h of heaps) {
			h.k = Math.min(1, h.k + dt * 0.75);
			if (!s.loose.includes(h.o)) h.gone = true;
			else if (Math.hypot(h.o.x - s.b.x, h.o.y - s.b.y) < 52) {
				h.gone = true;
				puff(h.o.x, h.o.y - 8, 16, ['#f8c3d2', '#f2a5bd', '#fff0f3'], 80);
				play('rustle');
			}
		}
		s.heaps = heaps.filter((h) => !h.gone);
	},
	list(s, t, list) {
		for (const h of s.heaps ?? [])
			list.push([
				h.o.y + 2,
				() => {
					const q = h.k * (foodOf(h.o.kind).shout ? 1.55 : 1);
					if (q > 0.03) show('heap', h.o.x, h.o.y + 5, 0, q);
				}
			]);
	},
	over(s, t) {
		flat(() => {
			for (let i = 0; i < 22; i++) {
				const y = ((i * 71 + t * (38 + (i % 4) * 9)) % 760) - 20;
				at(
					((i * 97.3 + Math.sin(t * 1.1 + i) * 26 + t * 14) % 440) - 20,
					y,
					() =>
						poly(
							[
								[-3.4, 0],
								[-1, -2.6],
								[2.6, -1.6],
								[3.4, 0.6],
								[0, 2.4]
							],
							P.pink[i % 3]
						),
					t * 2 + i,
					1,
					0.5 + Math.abs(Math.sin(t * 3 + i)) * 0.6
				);
			}
		});
	},
	bed: 'birds',
	calls: [
		['chime', 9],
		['chirp', 4],
		['swish', 9]
	]
};
