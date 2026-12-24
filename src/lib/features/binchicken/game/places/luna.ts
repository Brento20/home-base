import { SKIN, drawDodgem } from '../passersby.js';
import { flat, pass1, path, scatter, sky, stars } from '../scenery.js';
import { P, at, blob, box, g, line, poly } from '../scissors.js';
import { show } from '../stage.js';
import { TAU, W, calm, mix } from '../state.js';
import { crossList, crossing } from '../trouble.js';
import type { Place } from '../types.js';

/** The rollercoaster's line, for the track and the cars both. */
const track = (x: number) => 74 - 30 * Math.sin(x * 0.046 + 0.4) - 9 * Math.sin(x * 0.11);

export const luna: Place = {
	layout: 0,
	bin: 'circus',
	pack: 'bopper',
	props: ['bear', 'popcorn', 'balloons'],
	focus: 190,
	day: {
		sky: ['#e98f8a', '#f2a88c', '#f8c795', '#fde3b4'],
		grass: ['#ecd2a8', '#e6c799', '#dfbb8b', '#d6ae7d'],
		rugs: [
			['#38a3b8', '#fff3dc'],
			['#e8604c', '#fff3dc'],
			['#8f6bb0', '#f6e6d6'],
			['#4f9a84', '#fbeed2']
		],
		leaf: ['#7da35c', '#5f8a4c'],
		floor: ['#6d5872', '#57435f'],
		bits: ['#8f6bb0', '#fff3dc', '#ffc46b']
	},
	dusk: {
		sky: ['#120e2c', '#241445', '#4f1f5f', '#a83a6a'],
		sun: '#ffb0a0',
		grass: ['#5a4a66', '#50415c', '#453750', '#3a2e45'],
		rugs: [
			['#2f7384', '#b9a58f'],
			['#9a4a44', '#b9a58f'],
			['#6b5290', '#b0a093'],
			['#42755f', '#b0a084']
		],
		leaf: ['#4a5a4a', '#3a4a3f'],
		floor: ['#33264a', '#251b38'],
		cast: 'rgb(10 6 22 / .4)'
	},
	cuts: {
		wheel: [
			116,
			116,
			58,
			58,
			() => {
				g.beginPath();
				for (let i = 0; i < 12; i++) {
					g.moveTo(0, 0);
					g.lineTo(Math.cos(i * 0.5236) * 50, Math.sin(i * 0.5236) * 50);
				}
				line(P.night ? '#d9a0c0' : '#fff3dc', 1.5);
				for (const [r, w] of [
					[50, 3.6],
					[38, 2]
				]) {
					g.beginPath();
					g.arc(0, 0, r, 0, TAU);
					line('#e8604c', w);
				}
				blob(0, 0, 8, 8, '#ffc46b');
			}
		],
		cab0: [
			18,
			18,
			9,
			7,
			() => {
				box(-5.4, 0, 10.8, 8.5, 2, '#ffc46b');
				poly(
					[
						[-7, 0],
						[7, 0],
						[0, -5]
					],
					'#fff8e8'
				);
			}
		],
		cab1: [
			18,
			18,
			9,
			7,
			() => {
				box(-5.4, 0, 10.8, 8.5, 2, '#38a3b8');
				poly(
					[
						[-7, 0],
						[7, 0],
						[0, -5]
					],
					'#fff8e8'
				);
			}
		],
		cab2: [
			18,
			18,
			9,
			7,
			() => {
				box(-5.4, 0, 10.8, 8.5, 2, '#f592b3');
				poly(
					[
						[-7, 0],
						[7, 0],
						[0, -5]
					],
					'#fff8e8'
				);
			}
		],
		cart: [
			18,
			18,
			9,
			14,
			() => {
				box(-7, -8, 14, 8, 2.5, '#ffc46b');
				blob(-2.6, -10, 2.8, 2.8, SKIN);
				blob(3, -10, 2.8, 2.8, SKIN);
				box(-7, -5, 14, 2, 0, '#e8472a');
			}
		]
	},
	back(k) {
		sky(k, 280, 34);
		if (P.night)
			stars([
				[110, 8],
				[70, 4],
				[136, -2],
				[30, 14],
				[330, 50],
				[360, 12]
			]);
		const y = track,
			c = P.night ? '#7a5a86' : '#fff3dc';
		for (let x = k.x0; x < k.x1; x += 14) {
			g.beginPath();
			g.moveTo(x, 126);
			g.lineTo(x, y(x));
			g.moveTo(x, 126);
			g.lineTo(x + 14, y(x + 14) + 12);
			line(c, 1.4);
		}
		g.beginPath();
		for (let x = k.x0 - 6; x < k.x1 + 6; x += 3) g.lineTo(x, y(x));
		line('#38a3b8', 3.6);
	},
	live(t) {
		const y = track,
			p = pass1(t, 8, 3.6);
		if (p !== null)
			for (let i = 0; i < 4; i++) {
				const x = mix(-30, W + 80, p) - i * 15;
				show('cart', x, y(x) - 1, Math.atan2(y(x + 3) - y(x - 3), 6), 0.86);
			}
	},
	front() {
		for (const d of [-1, 1])
			poly(
				[
					[190 - 4, 58],
					[190 + 4, 58],
					[190 + d * 32 + 4, 136],
					[190 + d * 32 - 4, 136]
				],
				P.night ? '#c9a8c0' : '#fff3dc'
			);
	},
	near(t) {
		const a = calm ? 0.2 : t * 0.22;
		show('wheel', 190, 58, a);
		for (let i = 0; i < 12; i++)
			show(
				'cab' + (i % 3),
				190 + Math.cos(a + i * 0.5236) * 50,
				58 + Math.sin(a + i * 0.5236) * 50
			);
		if (P.night)
			flat(() => {
				for (let i = 0; i < 24; i++) {
					const q = a + i * 0.2618,
						on = calm || (i + ((t * 6) | 0)) % 4 < 2,
						x = 190 + Math.cos(q) * 50,
						y = 58 + Math.sin(q) * 50;
					if (on) blob(x, y, 5, 5, 'rgb(255 214 130 / .3)');
					blob(x, y, 1.6, 1.6, on ? '#fff0b0' : '#a8707a');
				}
			});
	},
	lip() {
		const tent = (x: number, w: number, h: number, c: string) => {
			poly(
				[
					[x - w, 141],
					[x + w, 141],
					[x + w, 139 - h * 0.55],
					[x - w, 139 - h * 0.55]
				],
				P.night ? '#ffe6c0' : '#fff3dc'
			);
			for (let i = 0; i < 4; i++)
				box(x - w + (i * w) / 2 + 1, 139 - h * 0.55, w / 4, h * 0.55 + 2, 0, c);
			poly(
				[
					[x - w - 5, 139 - h * 0.52],
					[x + w + 5, 139 - h * 0.52],
					[x, 139 - h]
				],
				c
			);
			poly(
				[
					[x - w * 0.35, 139 - h * 0.52],
					[x + w * 0.35, 139 - h * 0.52],
					[x, 139 - h]
				],
				'#fff3dc'
			);
			g.beginPath();
			g.moveTo(x, 139 - h);
			g.lineTo(x, 139 - h - 12);
			line('#5a3a3a', 1.4);
			poly(
				[
					[x, 139 - h - 12],
					[x + 11, 139 - h - 8.5],
					[x, 139 - h - 5]
				],
				c === '#e8604c' ? '#ffc46b' : '#e8604c'
			);
		};
		tent(98, 20, 42, '#38a3b8');
		tent(284, 21, 44, '#8f6bb0');
		tent(143, 19, 34, '#e8604c');
		tent(238, 19, 34, '#ffb02e');
		tent(44, 26, 52, '#f07f9c');
		tent(342, 28, 54, '#4f9a84');
	},
	decor(k) {
		for (const y of [375, 586]) {
			path(k, y, 40, P.floor[0], P.floor[1]);
			for (let x = k.x0; x < k.x1; x += 22) {
				box(x, y - 23, 11, 4, 0, '#ffc46b');
				box(x, y + 18, 11, 4, 0, '#ffc46b');
			}
		}
		scatter(
			k,
			30,
			(x, y, r, i) => {
				if (Math.abs(y - 375) < 28 || Math.abs(y - 586) < 28) return;
				const c = ['#e8604c', '#38a3b8', '#ffb02e', '#8f6bb0'][i % 4];
				if (i % 2) at(x, y, () => box(-3.5, -1.6, 7, 3.2, 0, c), r() * 3);
				else
					at(x, y, () => {
						poly(
							[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((j) => {
								const a = (j / 10) * TAU,
									q = j % 2 ? 3 : 7;
								return [Math.cos(a) * q, Math.sin(a) * q * 0.7];
							}),
							P.night ? '#c9a8c0' : '#fff3dc'
						);
					});
			},
			13
		);
		if (P.night)
			for (const [x, y, r] of [
				[60, 190, 90],
				[330, 190, 90],
				[196, 480, 120]
			]) {
				const q = g.createRadialGradient(x, y, 4, x, y, r);
				q.addColorStop(0, 'rgb(255 120 170 / .22)');
				q.addColorStop(1, 'rgb(255 120 170 / 0)');
				g.fillStyle = q;
				g.fillRect(x - r, y - r, r * 2, r * 2);
			}
	},
	step(s, dt) {
		crossing(s, dt, {
			lanes: [380, 591],
			speed: 215,
			every: 2.9,
			pack: 2,
			shout: 'Bzzt!',
			words: 'Dodged? No.',
			sound: 'zap'
		});
	},
	list(s, t, list) {
		crossList(s, t, list, drawDodgem);
	},
	/* Bulbs that chase each other along the string */
	under(s, t) {
		const n = 17;
		g.beginPath();
		for (let x = -20; x <= W + 20; x += 6)
			g.lineTo(x, 150 + 13 * Math.sin((x / W) * Math.PI * 3) ** 2);
		g.strokeStyle = '#3a2433';
		g.lineWidth = 1.3;
		g.stroke();
		flat(() => {
			for (let i = 0; i < n; i++) {
				const x = 4 + i * 24,
					y = 155 + 13 * Math.sin((x / W) * Math.PI * 3) ** 2,
					on = calm || (i + ((t * 5) | 0)) % 3 === 0,
					c = ['#ffd24a', '#ff6f5e', '#6fd0dc', '#ff9cc0'][i % 4];
				if (on && P.night) blob(x, y, 15, 14, 'rgb(255 200 120 / .22)');
				g.globalAlpha = on ? 1 : 0.5;
				blob(x, y, 4.6, 5.4, c);
				g.globalAlpha = 1;
				if (on) blob(x - 1.2, y - 1.6, 1.5, 1.6, '#fffbe6');
			}
		});
	},
	bed: 'crowd',
	calls: [
		['organ', 7],
		['whee', 8]
	]
};
