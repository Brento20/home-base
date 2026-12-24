import { SKIN, drawBike } from '../passersby.js';
import { daisies, hedge, lake, leaves, pace, path, puffs, sky, tufts, up } from '../scenery.js';
import { P, at, blob, box, poly } from '../scissors.js';
import { show } from '../stage.js';
import { W, mix } from '../state.js';
import { crossList, crossing } from '../trouble.js';
import type { Place } from '../types.js';

export const centennial: Place = {
	layout: 0,
	flip: true,
	lamps: 'storm',
	bin: 'timber',
	pack: 'bucket',
	props: ['basket', 'frisbee', 'thermos'],
	focus: 200,
	day: {
		sky: ['#bcd8c4', '#d3e0bd', '#ecebbd', '#fbf2c8'],
		sea: ['#a5cdb6', '#86b9a8', '#6aa598', '#559183'],
		grass: ['#c5cb78', '#b3c06a', '#a2b25e', '#91a353'],
		tuft: ['#7f9447', '#dbe08f'],
		leaf: ['#7da35c', '#5f8a4c'],
		bark: '#fbf0dc',
		pathc: ['#dccdb4', '#b9a789'],
		rugs: [
			['#c9604c', '#f6e6c8'],
			['#5f8a6a', '#f3ecd0'],
			['#d9a545', '#f8ecc8'],
			['#4f7f8f', '#efe6d0']
		]
	},
	dusk: {
		sky: ['#1f2f3a', '#3f5352', '#8a7a52', '#e2a850'],
		leaf: ['#4a6048', '#374b3a'],
		bark: '#c9b89a',
		pathc: ['#6f6a60', '#54504a'],
		sea: ['#6f7a68', '#4f6a66', '#3a545a', '#2b424c'],
		grass: ['#667050', '#5a6547', '#4e593f', '#434d37']
	},
	cuts: {
		swan: [
			40,
			36,
			20,
			28,
			() => {
				poly(
					[
						[-16, -2],
						[-14, -10],
						[-4, -8],
						[2, -13],
						[9, -6],
						[13, 0],
						[8, 4],
						[-10, 4]
					],
					'#3a3234'
				);
				poly(
					[
						[-14, -10],
						[-4, -9],
						[2, -4],
						[-8, -2]
					],
					'#54494b'
				);
				poly(
					[
						[7, -3],
						[12, -3],
						[9, -12],
						[12, -20],
						[15, -22],
						[15, -25],
						[9, -24],
						[5, -13]
					],
					'#3a3234'
				);
				poly(
					[
						[14, -25],
						[21, -22],
						[14, -21]
					],
					'#e2321f'
				);
				box(18, -22.6, 2, 1.6, 0, '#fffdf6');
			}
		],
		horse: [
			70,
			60,
			32,
			54,
			() => {
				const a = '#8f5a30',
					b = '#6b4126';
				for (const [x, r] of [
					[-15, 0.4],
					[-10, -0.35],
					[9, 0.35],
					[14, -0.45]
				])
					at(
						x,
						-20,
						() => {
							box(-2, 0, 4, 11, 1, b);
							at(0, 10, () => box(-1.6, 0, 3.4, 10, 0.8, b), -r * 0.8);
						},
						r
					);
				poly(
					[
						[-20, -30],
						[-28, -22],
						[-27, -10],
						[-23, -22],
						[-18, -26]
					],
					'#3a2a22'
				);
				poly(
					[
						[-20, -32],
						[12, -32],
						[17, -26],
						[14, -18],
						[-18, -18],
						[-22, -25]
					],
					a
				);
				poly(
					[
						[8, -30],
						[18, -48],
						[22, -50],
						[31, -42],
						[29, -38],
						[22, -40],
						[17, -22]
					],
					a
				);
				poly(
					[
						[7, -31],
						[16, -50],
						[20, -51],
						[12, -29]
					],
					'#3a2a22'
				);
				poly(
					[
						[18, -50],
						[20, -55],
						[22, -49]
					],
					a
				);
				box(-6, -34, 12, 5, 1, '#fffdf6');
				box(-4, -48, 9, 15, 2, '#c9352f');
				box(-2, -36, 5, 13, 1.5, '#f3e6d0');
				box(-2, -25, 6, 8, 1, '#33302f');
				blob(1, -51.5, 4, 4, SKIN);
				poly(
					[
						[-4, -52],
						[6, -52],
						[4, -57],
						[-2, -57]
					],
					'#33302f'
				);
			}
		],
		bat: [
			22,
			12,
			11,
			6,
			() => {
				poly(
					[
						[-10, -2],
						[-5, -5],
						[-1.5, -2],
						[0, -4],
						[1.5, -2],
						[5, -5],
						[10, -2],
						[6, 0],
						[3, 0],
						[0, 4],
						[-3, 0],
						[-6, 0]
					],
					'#1f1a24'
				);
			}
		]
	},
	back(k) {
		sky(k, 200, 34);
		up(k, [
			[238, 8, 0.7],
			[150, 16, 0.5]
		]);
		k.strip(70, (x) => -6 * Math.sin(x * 0.03) - 3 * Math.sin(x * 0.09), P.leaf[1], 100);
		hedge(k, 84, P.leaf[0], 11, 112);
		k.strip(92, () => 0, P.pathc[0], 104);
	},
	live(t) {
		const [x, f] = pace(t, 26, -40, W + 40, 260);
		show('horse', x, 99 - Math.abs(Math.sin(t * 7)) * 2.4, Math.sin(t * 7) * 0.05, f * 0.62, 0.62);
	},
	front(k) {
		lake(k, 99, 126);
		for (const [x, y] of [
			[232, 119],
			[246, 124],
			[108, 121],
			[172, 124]
		]) {
			blob(x, y, 8, 2.8, P.leaf[1]);
			blob(x + 1, y - 2, 2.4, 2, '#f592b3');
		}
	},
	near(t) {
		const [x, f] = pace(t, 6, 158, 246, 20);
		show('swan', x, 112 + Math.sin(t * 1.4) * 0.8, 0, f * 0.86, 0.86);
		for (const i of [1, 2, 3])
			show('swan', x - f * (13 + i * 9), 114 + Math.sin(t * 1.4 + i) * 0.8, 0, f * 0.42, 0.42);
		if (P.night)
			for (let i = 0; i < 26; i++) {
				const p = (t * 0.045 + i * 0.0385) % 1;
				show(
					'bat',
					mix(W + 30, -30, p),
					62 - p * 40 + Math.sin(i * 2.4) * 20 + Math.sin(t * 3 + i) * 3,
					0.1,
					0.45 + (i % 4) * 0.12,
					(0.45 + (i % 4) * 0.12) * (0.5 + 0.5 * Math.sin(t * 14 + i * 2))
				);
			}
	},
	lip(k) {
		hedge(k, 131, P.leaf[1], 7, 142);
		for (const [x, h, r] of [
			[70, 100, -0.05],
			[122, 82, 0.08],
			[322, 102, 0.04],
			[276, 80, -0.08]
		])
			at(
				x,
				141,
				() => {
					poly(
						[
							[-8, 0],
							[8, 0],
							[5, -h * 0.6],
							[6, -h],
							[-5, -h],
							[-6, -h * 0.5]
						],
						P.bark as string
					);
					for (let i = 10; i < h - 8; i += 11) {
						box(-5 + (i % 3), -i, 7, 1.6, 0.4, '#c9a583');
						poly(
							[
								[4, -i],
								[9, -i + 6],
								[5, -i + 6]
							],
							P.bark as string
						);
					}
					for (const [u, v, a, c] of [
						[-22, 0, 19, 0],
						[20, -2, 20, 0],
						[0, -12, 23, 1],
						[-10, 8, 13, 1],
						[16, 9, 12, 0]
					])
						puffs(u, -h + v, a, P.leaf[c]);
				},
				r
			);
	},
	decor(k) {
		path(k, 375, 34, P.pathc[0], P.pathc[1]);
		path(k, 586, 34, P.pathc[0], P.pathc[1]);
		for (const y of [375, 586])
			for (let x = k.x0 + 6; x < k.x1; x += 30) box(x, y - 1, 13, 2.4, 0.4, '#fff8e8');
		tufts(k, 26);
		daisies(k, 11);
		leaves(k, 14, ['#e9c46a', '#c98f45']);
	},
	step(s, dt) {
		crossing(s, dt, {
			lanes: [378, 589],
			speed: 205,
			every: 2.5,
			shout: 'Ding ding!',
			words: 'No brakes!',
			sound: 'bell'
		});
	},
	list(s, t, list) {
		crossList(s, t, list, drawBike);
	},
	bed: 'birds',
	calls: [
		['chirp', 2.6],
		['hooves', 9]
	]
};
