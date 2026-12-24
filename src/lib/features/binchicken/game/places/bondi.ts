import { foodOf } from '../../food.js';
import { play } from '../go.js';
import { SKIN } from '../passersby.js';
import { flat, gulls, lit, mixed, pace, scatter, sky, tower, up } from '../scenery.js';
import { P, at, blob, box, fill, g, inked, poly, shade } from '../scissors.js';
import { show } from '../stage.js';
import { W, clamp, mix } from '../state.js';
import type { Place } from '../types.js';

export const bondi: Place = {
	layout: 0,
	lamps: 'torches',
	bin: 'surf',
	pack: 'shades',
	props: ['bucket', 'board', 'sunscreen'],
	focus: 172,
	day: {
		sky: ['#86c9d3', '#a3d7d6', '#c6e6d8', '#eaf1d3'],
		sun: '#fff3b8',
		sea: ['#6cc0c6', '#43a9b8', '#2f93aa', '#227a96'],
		foam: '#fffdf4',
		shore: ['#c7b58d', '#a9b07c'],
		ledge: '#b58f68',
		grass: ['#f0d9a6', '#eccf98', '#e6c58c', '#deba7f'],
		rugs: [
			['#e8604c', '#fff3dc'],
			['#2f9fb0', '#fff3dc'],
			['#ffb93f', '#fff6e0'],
			['#5aa889', '#fbeed2']
		],
		leaf: ['#5a9a58', '#437f4c']
	},
	dusk: {
		sky: ['#2a3566', '#5a5590', '#c07a9a', '#f7b08c'],
		moon: '#f8efd8',
		shore: ['#5a5078', '#48426a'],
		ledge: '#4a3f5c',
		sea: ['#8f7fa8', '#6a6a9c', '#4c5688', '#364472'],
		grass: ['#a08a86', '#937d7c', '#857070', '#776465'],
		foam: '#f0d9d0',
		rugs: [
			['#8f4a54', '#b9a5a0'],
			['#4a6f8a', '#b9a5a0'],
			['#a37a4a', '#bca890'],
			['#547a78', '#b5a59c']
		],
		leaf: ['#4a6058', '#3a4f4e']
	},
	cuts: {
		surfer: [
			40,
			40,
			20,
			34,
			() => {
				poly(
					[
						[-17, 0],
						[0, -3],
						[18, -1],
						[0, 3]
					],
					'#ffc46b'
				);
				box(-6, -12, 3.4, 11, 1, SKIN);
				box(3, -12, 3.4, 11, 1, SKIN);
				box(-6, -16, 12, 7, 2, '#e8604c');
				box(-4, -25, 8, 11, 2, SKIN);
				at(3, -22, () => box(0, -1.4, 13, 3, 1.2, SKIN), -0.2);
				at(-3, -22, () => box(-13, -1.4, 13, 3, 1.2, SKIN), 0.2);
				blob(0, -29, 4, 4, '#6b3c28');
			}
		],
		paddler: [
			40,
			22,
			20,
			14,
			() => {
				poly(
					[
						[-17, 0],
						[0, -3],
						[18, -1],
						[0, 3]
					],
					'#8fd0d6'
				);
				box(-13, -6, 20, 4.4, 2, '#33424a');
				blob(9, -7, 4, 4, '#d9a35c');
				at(8, -3, () => box(0, -1, 9, 2.6, 1, SKIN), 0.4);
			}
		],
		tower: [
			80,
			96,
			40,
			90,
			() => {
				for (const [x, r] of [
					[-20, 0.12],
					[20, -0.12],
					[-8, 0.04],
					[8, -0.04]
				])
					at(x, 0, () => box(-1.6, -38, 3.2, 38, 0.4, '#e9dcc8'), r);
				poly(
					[
						[-22, -12],
						[20, -34],
						[20, -31],
						[-22, -9]
					],
					'#e9dcc8'
				);
				box(-26, -42, 52, 5, 0.6, '#fffdf4');
				box(-20, -66, 40, 25, 1, '#2f93aa');
				box(-15, -61, 30, 11, 0.6, lit('#dff0f2'));
				box(-20, -48, 40, 4, 0, '#fffdf4');
				poly(
					[
						[-27, -65],
						[27, -65],
						[21, -74],
						[-21, -74]
					],
					'#e8472a'
				);
				for (let i = 0; i < 6; i++) box(-25 + i * 9.6, -51, 1.4, 10, 0.2, '#fffdf4');
				box(-0.8, -88, 1.8, 15, 0.3, '#8a8f8c');
				poly(
					[
						[1, -88],
						[14, -86],
						[14, -81],
						[1, -80]
					],
					'#e2321f'
				);
				poly(
					[
						[1, -84],
						[14, -83.5],
						[14, -78],
						[1, -77]
					],
					'#ffc93c'
				);
			}
		],
		flag: [
			40,
			60,
			8,
			54,
			() => {
				box(-1.2, -48, 2.4, 48, 0.5, '#fff8e8');
				poly(
					[
						[1, -48],
						[28, -46],
						[27, -36],
						[1, -36]
					],
					'#e2321f'
				);
				poly(
					[
						[1, -36],
						[27, -36],
						[28, -26],
						[1, -25]
					],
					'#ffc93c'
				);
			}
		]
	},
	back(k) {
		sky(k, 236, 32);
		up(k, [
			[166, 6, 0.8],
			[292, 18, 0.7]
		]);
		const home = (x: number, y: number, w: number, h: number, c: string) =>
			tower(x, y, w, h, P.night ? mixed(c) : c);
		g.beginPath();
		g.moveTo(k.x0 - 9, 104);
		g.lineTo(k.x0 - 9, 44);
		g.quadraticCurveTo(60, 40, 104, 58);
		g.quadraticCurveTo(136, 70, 150, 92);
		g.lineTo(150, 104);
		g.closePath();
		fill(P.shore[1]);
		for (const [x, y, w, h, c] of [
			[4, 58, 18, 24, '#fbf0d9'],
			[24, 58, 15, 17, '#f2d3b0'],
			[41, 59, 17, 24, '#e9a58c'],
			[60, 61, 18, 19, '#fbf0d9'],
			[80, 66, 15, 20, '#a9c7c0'],
			[97, 71, 14, 13, '#f0c27a'],
			[30, 74, 16, 13, '#a9c7c0'],
			[52, 77, 18, 14, '#f7e2c0'],
			[73, 80, 15, 12, '#e9a58c']
		] as const)
			home(x, y, w, h, c);
		// the ocean pool, white as a tooth
		poly(
			[
				[k.x0 - 9, 108],
				[k.x0 - 9, 92],
				[70, 90],
				[112, 88],
				[140, 94],
				[148, 108]
			],
			P.ledge
		);
		box(60, 76, 50, 13, 1, P.night ? '#c9bccb' : '#fffdf6');
		for (let x = 64; x < 106; x += 8) box(x, 79, 5, 5, 0.3, lit('#7fb7c4'));
		box(54, 88, 74, 11, 1.4, P.night ? '#c9bccb' : '#fffdf6');
		box(57, 90, 68, 7, 1, P.night ? '#5d86b0' : '#5fd0d6');
		flat(() => {
			for (const y of [92, 94.5]) {
				g.fillStyle = 'rgb(255 255 255 / .5)';
				g.fillRect(59, y, 64, 0.8);
			}
		});
		g.beginPath();
		g.moveTo(k.x1 + 9, 108);
		g.lineTo(k.x1 + 9, 52);
		g.quadraticCurveTo(330, 50, 300, 72);
		g.quadraticCurveTo(280, 88, 268, 96);
		g.lineTo(268, 108);
		g.closePath();
		fill(P.shore[0]);
		for (const [x, y, w, h, c] of [
			[304, 82, 14, 13, '#fbf0d9'],
			[321, 74, 17, 18, '#e9a58c'],
			[341, 70, 16, 22, '#f2d3b0'],
			[360, 68, 18, 17, '#a9c7c0'],
			[334, 88, 18, 13, '#f7e2c0']
		] as const)
			home(x, y, w, h, c);
		k.strip(94, k.wave(0, 27, 4), P.sea[1], 124);
	},
	live(t) {
		const [x, f] = pace(t, 7, 150, 290, 30);
		show('paddler', x, 100 + Math.sin(t * 1.6) * 1.5, Math.sin(t * 1.4) * 0.06, f * 0.8, 0.8);
	},
	front(k) {
		k.strip(103, k.wave(9, 31, 6), P.sea[2], 130);
	},
	near(t) {
		const [x, f] = pace(t, 24, 60, 330, 100);
		show(
			'surfer',
			x,
			113 + Math.sin(t * 1.9) * 2.4,
			Math.sin(t * 1.3) * 0.14 - f * 0.08,
			f * 0.86,
			0.86
		);
		gulls(t, 3, 26, 20);
	},
	lip(k) {
		k.strip(112, k.wave(3, 35, 7), P.foam, 134);
		k.strip(117, k.wave(3, 35, 7), P.sea[1], 134);
		k.strip(122, k.wave(20, 38, 7), P.foam, 140);
		k.strip(127, k.wave(20, 38, 7), P.sea[0], 142);
	},
	/* Wet sand first, then dry */
	shore(k) {
		const to = k.y0 + k.h + 9;
		k.strip(134, k.wave(8, 30, 4), P.foam, to);
		k.strip(139, k.wave(8, 30, 4), P.night ? '#7a6872' : '#dcc08c', to);
		k.strip(155, (x) => 3 * Math.sin(x * 0.03), P.grass[0], to);
	},
	decor(k) {
		scatter(
			k,
			26,
			(x, y, r, i) => {
				if (i % 3 === 0) {
					for (const d of [0, 8]) blob(x + d, y + d * 0.7, 2.2, 3.6, 'rgb(120 80 40 / .22)', 0.3);
				} else if (i % 3 === 1)
					poly(
						[
							[x - 4, y],
							[x, y - 5],
							[x + 4, y],
							[x, y + 2]
						],
						'#fbe3d0'
					);
				else
					at(
						x,
						y,
						() => {
							for (let a = 0; a < 5; a++)
								at(
									0,
									0,
									() =>
										poly(
											[
												[-1.6, 0],
												[1.6, 0],
												[0, -6]
											],
											'#e8845c'
										),
									a * 1.257
								);
						},
						r() * 3
					);
			},
			9
		);
		at(204, 566, () => {
			poly(
				[
					[-22, 4],
					[-16, -14],
					[-8, -14],
					[-6, -8],
					[2, -8],
					[4, -18],
					[12, -18],
					[16, 4]
				],
				P.night ? '#a58f86' : '#f7e4b6'
			);
			for (const [x, y] of [
				[-12, -14],
				[8, -18]
			])
				poly(
					[
						[x, y],
						[x, y - 9],
						[x + 6, y - 6.5],
						[x, y - 4]
					],
					'#e8472a'
				);
		});
	},
	start(s) {
		s.surf = { t: -2.6, far: 205, y: 136, back: false };
	},
	step(s, dt) {
		const v = s.surf;
		const b = s.b;
		if (!v) return;
		v.t += dt;
		const T = v.t;
		v.y =
			T < 0
				? 136
				: T < 1.5
					? mix(136, 136 + v.far, 1 - (1 - T / 1.5) ** 2)
					: T < 1.9
						? 136 + v.far
						: mix(136 + v.far, 130, clamp((T - 1.9) / 2, 0, 1));
		v.back = T > 1.9;
		if (T > 0 && T - dt <= 0) play('crash');
		if (T > 4) {
			v.t = -1.7 - s.rnd() * 1.2;
			v.far = 140 + s.rnd() * 125;
		}
		s.slow = b.y < v.y ? 0.55 : 1;
		if (b.y < v.y && v.back) b.vy -= 120 * dt;
		if (v.back)
			for (const o of s.loose)
				if (o.y < v.y + 4 && o.y > 150 && o.z < 1) {
					o.y -= (foodOf(o.kind).shout ? 14 : 62) * dt;
					o.x += Math.sin(s.t * 5 + o.x) * 14 * dt;
					if (o.y < 172) {
						if (foodOf(o.kind).shout) o.y = 172;
						else o.gone = true;
					}
				}
		s.loose = s.loose.filter((o) => !o.gone);
	},
	under(s, t) {
		const v = s.surf;
		if (!v?.y || v.y < 142) return;
		const k = clamp((v.y - 136) / 90, 0.3, 1),
			edge = (x: number) =>
				v.y -
				Math.abs(Math.sin(((x + 12 + t * 7) * Math.PI) / 37)) * 9 * k +
				5 * Math.sin(x * 0.03 + t),
			lip = (x: number) => 135 - Math.abs(Math.sin(((x + 8) * Math.PI) / 30)) * 4;
		const sheet = (o: number, c: string) => {
			g.beginPath();
			for (let x = -90; x <= W + 90; x += 6) g.lineTo(x, Math.max(lip(x), edge(x) + o));
			for (let x = W + 90; x >= -90; x -= 6) g.lineTo(x, lip(x));
			g.closePath();
			g.fillStyle = c;
			g.fill();
		};
		g.save();
		g.shadowColor = P.drop;
		g.shadowOffsetY = 3;
		sheet(0, P.foam);
		g.restore();
		sheet(-7, P.sea[0]);
		for (let i = 1; i < 6; i++) {
			const o = -i * 34 + 2;
			if (v.y + o < 146) break;
			g.globalAlpha = 0.55;
			sheet(o + 3, P.foam);
			g.globalAlpha = 1;
			sheet(o, P.sea[i % 2]);
		}
	},
	list(s, t, list) {
		list.push([
			188,
			() => {
				shade(202, 188, 22, 8, 56);
				show('tower', 202, 188);
			}
		]);
		for (const [x, f] of [
			[132, 1],
			[276, -1]
		])
			list.push([
				182,
				() => {
					shade(x, 182, 4, 2, 24);
					show('flag', x, 182, 0, f, 1 + Math.sin(t * 6) * 0.015);
				}
			]);
		for (const [x, y, c, n] of [
			[34, 212, '#e8604c', 1],
			[40, 418, '#2f9fb0', 1],
			[354, 492, '#f07f9c', -1]
		] as const)
			list.push([
				y,
				() =>
					inked(95, () =>
						at(
							x,
							y,
							() => {
								shade(0, 0, 16, 7, 34);
								box(-1.3, -46, 2.6, 46, 0.5, '#fff8e8');
								for (let i = 0; i < 6; i++) {
									const a = Math.PI + (i / 6) * Math.PI,
										b = a + Math.PI / 6;
									g.beginPath();
									g.moveTo(0, -62);
									g.quadraticCurveTo(
										Math.cos(a) * 20,
										-64 + Math.sin(a) * 8,
										Math.cos(a) * 34,
										-40 + Math.sin(a) * 9
									);
									g.lineTo(Math.cos(b) * 34, -40 + Math.sin(b) * 9);
									g.quadraticCurveTo(Math.cos(b) * 20, -64 + Math.sin(b) * 8, 0, -62);
									g.closePath();
									fill(i % 2 ? '#fff6e0' : P.night ? mixed(c) : c);
								}
							},
							0.16 * n
						)
					)
			]);
	},
	bed: 'sea',
	calls: [['gull', 3]]
};
