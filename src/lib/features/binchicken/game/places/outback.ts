import { drawRoo, wheel } from '../passersby.js';
import { flat, gum, halo, lit, pass1, scatter, sky, stars } from '../scenery.js';
import { P, at, blob, box, fill, g, inked, line, poly, shade } from '../scissors.js';
import { show } from '../stage.js';
import { TAU, W, calm, game, mix, seeded } from '../state.js';
import { crossList, crossing, windBits, windy } from '../trouble.js';
import type { Place } from '../types.js';

export const outback: Place = {
	layout: 0,
	bin: 'drum',
	pack: 'cork',
	props: ['billy', 'swag', 'gaslamp'],
	focus: 200,
	day: {
		sky: ['#6fb3cc', '#94c7cf', '#c3dccb', '#f3e6bc'],
		shore: ['#a65a48', '#8a4640'],
		grass: ['#d98a58', '#d07c4c', '#c56f43', '#b7623b'],
		tuft: ['#c9b866', '#e6d88c'],
		leaf: ['#8fa370', '#71895a'],
		bark: '#f3e4d0',
		van: ['#fbf0d9', '#4fa3a0'],
		rugs: [
			['#4f8f9a', '#f4e6ca'],
			['#e9b04f', '#f8e8c2'],
			['#f0dcbb', '#8a5a68'],
			['#5c7f6c', '#efe0c0']
		]
	},
	dusk: {
		sky: ['#0d1030', '#1a1a45', '#3b2a5a', '#a8503e'],
		shore: ['#33203c', '#28192f'],
		grass: ['#6a3c3c', '#5e3536', '#522e30', '#46272a'],
		tuft: ['#6f6450', '#91855e'],
		leaf: ['#3f4c44', '#303b38'],
		bark: '#c2ab9e',
		van: ['#bda59a', '#3a6470'],
		cast: 'rgb(8 5 18 / .44)',
		rugs: [
			['#3a5a6a', '#9c8c7c'],
			['#8c6a42', '#a48f72'],
			['#94826f', '#5f4050'],
			['#40584c', '#948574']
		]
	},
	cuts: {
		vane: [
			48,
			48,
			24,
			24,
			() => {
				for (let i = 0; i < 12; i++)
					at(
						0,
						0,
						() =>
							poly(
								[
									[-1.5, -4],
									[1.5, -4],
									[4.4, -20],
									[-3, -20]
								],
								i % 2 ? '#f1ecdd' : '#c4c8c2'
							),
						i * 0.5236
					);
				g.beginPath();
				g.arc(0, 0, 13, 0, TAU);
				line('#8a8f8c', 1);
				blob(0, 0, 3, 3, '#e56a57');
			}
		],
		road: [
			104,
			26,
			52,
			20,
			() => {
				box(30, -13, 16, 13, 1.5, '#e8472a');
				box(38, -11, 7, 5, 0.6, lit('#bfe0ea'));
				box(46, -5, 3, 5, 0.6, '#d5dcde');
				for (const x of [-46, -20, 5]) {
					box(x, -14, 23, 12, 1, '#e9e4d6');
					box(x + 2, -11, 19, 2, 0, '#38a3b8');
				}
				for (let x = -42; x < 46; x += 7) blob(x, 0, 2.2, 2.2, '#33302f');
			}
		]
	},
	back(k) {
		sky(k, 306, 58);
		if (P.night) {
			// more sky than anywhere else gets
			const rnd = seeded(12);
			flat(() => {
				for (let w = 44; w > 3; w -= 3) {
					const a = 0.022 + (44 - w) * 0.0006;
					g.beginPath();
					g.moveTo(k.x0 - 10, 96);
					g.bezierCurveTo(90, 40, 170, 52, 300, k.y0 - 30);
					g.strokeStyle = `rgb(214 206 255 / ${a})`;
					g.lineWidth = w;
					g.stroke();
				}
				for (let i = 0; i < 190; i++) {
					const u = rnd(),
						on = i < 110,
						x = on ? mix(-10, 300, u) : k.x0 + rnd() * k.w,
						y = on
							? 96 - 112 * u + 12 * Math.sin(u * 6) + (rnd() - 0.5) * 36
							: k.y0 + rnd() * (100 - k.y0);
					blob(
						x,
						y,
						0.5 + rnd() * 0.7,
						0.5 + rnd() * 0.7,
						`rgb(255 246 220 / ${(0.4 + rnd() * 0.6).toFixed(2)})`
					);
				}
			});
			stars([
				[150, 16],
				[226, 12],
				[80, 8],
				[262, 36],
				[116, 34],
				[196, 44]
			]); // the Cross
			stars([
				[176, 4],
				[184, 24],
				[172, 18],
				[190, 14]
			]);
		}
		g.beginPath();
		g.moveTo(96, 104);
		g.lineTo(108, 84);
		g.lineTo(140, 80);
		g.lineTo(196, 81);
		g.lineTo(212, 90);
		g.lineTo(226, 104);
		g.closePath();
		fill(P.shore[0]);
		k.strip(100, (x) => -2 * Math.sin(x * 0.03), P.shore[1], 130);
	},
	live(t) {
		const p = pass1(t, 15, 9, 3);
		if (p === null) return;
		const x = mix(-70, W + 70, p);
		flat(() => {
			for (let i = 0; i < 9; i++)
				blob(
					x - 50 - i * 9,
					103 - i * 1.1 + Math.sin(t * 4 + i) * 1.4,
					4 + i * 1.3,
					3 + i * 0.9,
					`rgb(${P.night ? '150 100 90' : '232 160 110'} / ${(0.55 - i * 0.055).toFixed(2)})`
				);
		});
		show('road', x, 106, 0, 0.82);
	},
	front(k) {
		k.strip(112, (x) => -4 * Math.sin(x * 0.02 + 1), P.grass[3], 142);
		at(262, 134, () => {
			for (const x of [-11, 11]) {
				g.beginPath();
				g.moveTo(x, 0);
				g.lineTo(x * 0.16, -74);
				line('#8a8f8c', 2.2);
			}
			for (const y of [-16, -34, -52]) {
				const u = 11 * (1 + y / 88);
				g.beginPath();
				g.moveTo(-u, y);
				g.lineTo(u, y);
				line('#8a8f8c', 1.9);
			}
			poly(
				[
					[0, -79.5],
					[26, -86],
					[26, -70],
					[0, -76.5]
				],
				'#e56a57'
			);
			box(16, -9, 26, 11, 1, '#aab4b8');
		});
	},
	near(t) {
		show('vane', 262, 56, calm ? 0.3 : t * 1.7);
	},
	lip() {
		at(164, 136, () => {
			const [a, b] = P.van;
			poly(
				[
					[36, -9],
					[54, -6],
					[54, -3],
					[36, -4]
				],
				'#5a5552'
			);
			g.beginPath();
			g.moveTo(-40, -6);
			g.lineTo(-40, -30);
			g.quadraticCurveTo(-38, -46, -22, -46);
			g.lineTo(24, -46);
			g.quadraticCurveTo(38, -44, 38, -28);
			g.lineTo(38, -6);
			g.closePath();
			fill(a);
			box(-40, -23, 78, 7, 0, b);
			box(-32, -39, 20, 13, 2, lit('#8fc3c9'));
			box(6, -38, 14, 32, 1.5, b);
			box(9, -35, 8, 9, 1, lit('#8fc3c9'));
			wheel(-12, -4, 7);
			for (let i = 0; i < 6; i++)
				poly(
					[
						[-44 + i * 9, -45],
						[-35 + i * 9, -45],
						[-40 + i * 9 - 4, -28],
						[-49 + i * 9 - 4, -28]
					],
					i % 2 ? '#fff8e8' : '#e56a57'
				);
			for (const x of [-52, -4]) box(x, -29, 1.8, 29, 0.4, '#8a8f8c');
		});
		gum(84, 144, 84);
		gum(346, 144, 62, -0.9);
	},
	decor(k) {
		scatter(
			k,
			26,
			(x, y, r, i) => {
				if (i % 4 === 0) {
					blob(x, y, 7, 4, P.grass[3]);
					blob(x - 1, y - 1.5, 5, 2.6, P.night ? '#8a5a50' : '#e8a77c');
				} else
					for (const [a, l] of [
						[-0.9, 9],
						[-0.45, 12],
						[0, 14],
						[0.45, 12],
						[0.9, 9]
					])
						at(
							x,
							y,
							() =>
								poly(
									[
										[-1.6, 0],
										[1.6, 0],
										[0, -l]
									],
									P.tuft[i % 3 ? 0 : 1]
								),
							a
						);
			},
			19
		);
		at(
			38,
			590,
			() => {
				blob(0, 0, 15, 8, '#e9dcc4');
				blob(-13, 1, 8, 5, '#e9dcc4');
				for (const x of [-16, -11]) blob(x, 0, 1.6, 1.8, '#5a4132');
				poly(
					[
						[2, -6],
						[16, -14],
						[18, -11],
						[6, -2]
					],
					'#e9dcc4'
				);
			},
			0.1,
			0.8
		);
		if (P.night) halo(200, 236, 150, 0.5);
	},
	step(s, dt) {
		crossing(s, dt, {
			lanes: [380, 590, 210],
			speed: 190,
			every: 3.1,
			hop: true,
			words: 'Boing!',
			sound: 'boing'
		});
		windy(s, dt, { first: 2, gap: 2.6, push: 7.5 });
	},
	list(s, t, list) {
		crossList(s, t, list, drawRoo);
		list.push([
			240,
			() => {
				shade(200, 240, 16, 6, 14);
				inked(97, () =>
					at(200, 240, () => {
						for (let i = 0; i < 9; i++)
							blob(
								Math.cos(i * 0.7) * 18,
								Math.sin(i * 0.7) * 7,
								4,
								3,
								i % 2 ? '#8a7f78' : '#a59a92'
							);
						for (const r of [-0.35, 0.35])
							at(0, -2, () => box(-14, -2.5, 28, 5, 1.5, '#5a3a28'), r);
						if (P.night) {
							const f = (h: number, w: number, c: string, o: number) =>
								poly(
									[
										[-w, -3],
										[-w * 0.8 + Math.sin(t * 9 + o) * 1.5, -h * 0.5],
										[Math.sin(t * 7 + o) * 4, -h],
										[w * 0.8 + Math.sin(t * 8 + o) * 1.5, -h * 0.55],
										[w, -3]
									],
									c
								);
							f(32 + Math.sin(t * 11) * 4, 12, '#e8472a', 0);
							f(23 + Math.sin(t * 13) * 3, 8, '#ff9a3c', 1);
							f(13, 4.5, '#ffe58a', 2);
						}
					})
				);
				if (P.night)
					flat(() => {
						for (let i = 0; i < 6; i++) {
							const u = (t * 0.6 + i / 6) % 1;
							blob(
								200 + Math.sin(i * 5 + t * 2) * 12,
								214 - u * 60,
								1.3 * (1 - u) + 0.3,
								1.3 * (1 - u) + 0.3,
								'#ffc46b'
							);
						}
					});
			}
		]);
	},
	/* And the flies, who've found you */
	over(s, t) {
		windBits(s, ['#e8a77c', '#c9b866', '#d98a58'], 16);
		if (game.mode === 'menu') return;
		const h = s.b.neck[s.b.neck.length - 1];
		flat(() => {
			for (let i = 0; i < 6; i++) {
				const x = h.x + Math.sin(t * (2.3 + i * 0.4) + i * 2) * (20 + i * 3),
					y = h.y - 6 + Math.sin(t * (3.1 + i * 0.3) + i) * 16,
					f = Math.sin(t * 60 + i) > 0;
				blob(x - 1.5, y - 1.4, 1.8, f ? 1.2 : 0.5, 'rgb(255 255 255 / .6)');
				blob(x + 1.5, y - 1.4, 1.8, f ? 1.2 : 0.5, 'rgb(255 255 255 / .6)');
				blob(x, y, 1.7, 1.4, '#1d1316');
			}
		});
	},
	bed: 'crickets',
	calls: [
		['buzz', 4],
		['crow', 9]
	]
};
