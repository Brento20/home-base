import { drawDog } from '../passersby.js';
import { daisies, flat, hedge, lit, pass1, sky, tower, tree, tufts, up } from '../scenery.js';
import { P, at, blob, box, fill, g, line, pen, poly } from '../scissors.js';
import { show } from '../stage.js';
import { W, game, mix } from '../state.js';
import { crookList, pinching } from '../trouble.js';
import type { Place } from '../types.js';

export const sydneypark: Place = {
	layout: 1,
	flip: true,
	lamps: 'globes',
	bin: 'dogs',
	pack: 'sweat',
	props: ['kite', 'bowl', 'coffee'],
	focus: 194,
	day: {
		sky: ['#f0a78c', '#f4bd92', '#f8d3a0', '#fce7bf'],
		brick: ['#c0603f', '#a24b33'],
		grass: ['#c3c878', '#aebc68', '#9bab5c', '#889a50'],
		tuft: ['#75893f', '#d6dc8c'],
		leaf: ['#8aa657', '#6c8c49'],
		rugs: [
			['#e07a4c', '#fbe9cf'],
			['#4f7f8f', '#f1e6cf'],
			['#7f9a5a', '#f3ecd0'],
			['#b5607a', '#f8e4dc']
		]
	},
	dusk: {
		sky: ['#2a1730', '#6a2740', '#b8433c', '#f08a3c'],
		shore: ['#4a2438', '#3a1c30'],
		brick: ['#5f2a30', '#451d28'],
		leaf: ['#4a5a44', '#364636']
	},
	cuts: {
		plane: [
			120,
			46,
			60,
			26,
			() => {
				poly(
					[
						[-50, -4],
						[-58, -20],
						[-49, -20],
						[-38, -6]
					],
					'#e8472a'
				);
				g.beginPath();
				g.moveTo(-52, -2);
				g.lineTo(-44, -8);
				g.lineTo(40, -9);
				g.quadraticCurveTo(56, -7, 57, 0);
				g.quadraticCurveTo(50, 5, 36, 5);
				g.lineTo(-40, 4);
				g.closePath();
				fill('#fffdf6');
				box(-44, -1.5, 96, 2.2, 0.4, '#e8472a');
				flat(() => {
					for (let x = -34; x < 40; x += 5)
						blob(x, -4.5, 1.1, 1.3, P.night ? '#ffcf87' : '#5d7f96');
				});
				poly(
					[
						[2, 0],
						[16, 0],
						[-12, 18],
						[-20, 18]
					],
					'#d5dcde'
				);
				box(-4, 7, 13, 5, 2, '#8a949a');
				poly(
					[
						[-46, -4],
						[-36, -4],
						[-50, 3],
						[-55, 3]
					],
					'#d5dcde'
				);
				poly(
					[
						[47, -5],
						[53, -4],
						[54, -1],
						[47, -1]
					],
					'#5d7f96'
				);
			}
		],
		kiteA: [
			36,
			74,
			18,
			26,
			() => {
				poly(
					[
						[0, -22],
						[15, -2],
						[0, 18],
						[-15, -2]
					],
					'#ffc93c'
				);
				poly(
					[
						[0, -22],
						[15, -2],
						[0, -2]
					],
					'#e8472a'
				);
				poly(
					[
						[0, 18],
						[-15, -2],
						[0, -2]
					],
					'#38a3b8'
				);
				g.beginPath();
				g.moveTo(0, 18);
				g.quadraticCurveTo(8, 28, 0, 36);
				g.quadraticCurveTo(-7, 42, 1, 46);
				line('#8a7568', 0.9);
				for (const [x, y] of [
					[4, 26],
					[-1, 36],
					[0, 45]
				])
					poly(
						[
							[x - 5, y - 2],
							[x, y],
							[x - 5, y + 2],
							[x + 5, y - 2],
							[x, y],
							[x + 5, y + 2]
						],
						'#f592b3'
					);
			}
		],
		kiteB: [
			60,
			40,
			30,
			18,
			() => {
				poly(
					[
						[-26, 4],
						[0, -14],
						[26, 4],
						[12, 2],
						[0, 8],
						[-12, 2]
					],
					'#8f6bb0'
				);
				poly(
					[
						[-26, 4],
						[0, -14],
						[0, 8],
						[-12, 2]
					],
					'#b08ad0'
				);
				for (const x of [-7, 0, 7])
					poly(
						[
							[x - 1.4, 4],
							[x + 1.4, 4],
							[x, 19]
						],
						'#ffc93c'
					);
			}
		]
	},
	back(k) {
		sky(k, 194, 30);
		up(k, [
			[150, 0, 0.7],
			[276, 14, 0.8]
		]);
		for (const [x, w, h] of [
			[44, 12, 22],
			[60, 9, 32],
			[74, 13, 26],
			[88, 9, 20],
			[286, 9, 20],
			[296, 12, 30],
			[312, 9, 40],
			[326, 14, 24]
		])
			tower(x, 92, w, h, P.shore[0]);
	},
	live(t) {
		const p = pass1(t, 13, 7, 2);
		if (p !== null) show('plane', mix(W + 70, -70, p), mix(8, 52, p), -0.12, -0.92, 0.92);
	},
	front(k) {
		k.strip(88, (x) => -10 * Math.sin(x * 0.016) - 3 * Math.sin(x * 0.07), P.leaf[1], 126);
	},
	lip(k) {
		const stack = (x: number, h: number, w: number) => {
			poly(
				[
					[x - w, 124],
					[x + w, 124],
					[x + w * 0.62, 124 - h],
					[x - w * 0.62, 124 - h]
				],
				P.brick[0]
			);
			const keep = pen.lift;
			pen.lift = 0.5;
			for (let i = 8; i < h - 8; i += 7) {
				const u = w * mix(1, 0.62, i / h);
				for (let j = 0; j < 2; j++)
					box(x - u + 2 + (j ? u : 0) + (i % 2) * 1.5, 124 - i, u - 3.5, 3, 0.3, P.brick[1]);
			}
			pen.lift = keep;
			box(x - w * 0.62 - 2.5, 124 - h - 4, w * 1.24 + 5, 7, 1, P.brick[1]);
			box(x - w * 0.8 - 1, 124 - h * 0.62, w * 1.6 + 2, 4, 0.5, P.brick[1]);
		};
		stack(128, 96, 11);
		stack(164, 112, 12);
		stack(222, 116, 12);
		stack(258, 98, 11);
		box(112, 104, 162, 22, 1, P.brick[1]);
		poly(
			[
				[106, 105],
				[280, 105],
				[268, 94],
				[118, 94]
			],
			P.night ? '#4d3d45' : '#8e7f86'
		);
		for (let x = 122; x < 266; x += 21) {
			g.beginPath();
			g.moveTo(x, 126);
			g.lineTo(x, 116);
			g.arc(x + 6, 116, 6, Math.PI, 0);
			g.lineTo(x + 12, 126);
			g.closePath();
			fill(lit('#5c2f28'));
		}
		hedge(k, 131, P.leaf[0], 9, 142);
		tree(76, 141, 1.1, P.leaf[1], P.leaf[0]);
		tree(312, 141, 1.2, P.leaf[1], P.leaf[0]);
	},
	near(t) {
		for (const [key, x, y, a] of [
			['kiteA', 88, 40, 0],
			['kiteB', 296, 54, 2]
		] as const) {
			const u = x + Math.sin(t * 0.9 + a) * 9,
				v = y + Math.sin(t * 1.4 + a) * 5;
			g.beginPath();
			g.moveTo(u, v);
			g.quadraticCurveTo(x + (a ? 14 : -10), 104, x + (a ? 30 : -30), 138);
			g.strokeStyle = 'rgb(255 250 236 / .55)';
			g.lineWidth = 0.7;
			g.stroke();
			show(key, u, v, Math.sin(t * 1.2 + a) * 0.18 + (a ? -0.1 : 0.15), 0.72);
		}
	},
	under() {
		const p = pass1(game.tide, 13, 7, 2);
		if (p !== null)
			flat(() =>
				at(
					mix(W + 150, -30, p),
					mix(210, 470, p),
					() =>
						poly(
							[
								[60, 0],
								[18, -6],
								[-4, -44],
								[-16, -44],
								[-6, -6],
								[-44, -4],
								[-56, -18],
								[-62, -18],
								[-56, 0],
								[-62, 18],
								[-56, 18],
								[-44, 4],
								[-6, 6],
								[-16, 44],
								[-4, 44],
								[18, 6]
							],
							'rgb(60 40 40 / .16)'
						),
					2.5,
					1.2,
					0.8
				)
			);
	},
	decor(k) {
		tufts(k, 34);
		daisies(k, 8);
		for (const [x, y] of [
			[196, 330],
			[50, 560],
			[330, 590]
		])
			at(x, y, () => {
				blob(0, 0, 5, 4.6, '#d6e04a');
				flat(() => {
					g.beginPath();
					g.arc(-5, 0, 4.6, -0.9, 0.9);
					line('#fff8e8', 1);
				});
			});
	},
	step(s, dt) {
		pinching(s, dt, {
			many: 2,
			from: 'back',
			speed: 112,
			patience: 5.5,
			rest: 1.6,
			words: 'Oi! Drop it!'
		});
	},
	list(s, t, list) {
		crookList(s, t, list, drawDog);
	},
	bed: 'wind',
	calls: [
		['bark', 6],
		['plane', 13]
	]
};
