import { bubble } from '../cast.js';
import { play } from '../go.js';
import { drawGardener } from '../passersby.js';
import { daisies, flat, halo, hedge, lit, pace, palm, pass1, sky, tufts, up } from '../scenery.js';
import { P, at, blob, box, fill, g, inked, line, pen, poly, shade } from '../scissors.js';
import { show } from '../stage.js';
import { W, mix, seeded } from '../state.js';
import type { Place } from '../types.js';

export const garden: Place = {
	layout: 1,
	lamps: 'fairy',
	bin: 'iron',
	pack: 'bonnet',
	props: ['basket', 'teapot', 'posy'],
	focus: 190,
	day: {
		sky: ['#a9d3cf', '#c3dfcf', '#e2e8c4', '#f8ecbd'],
		sea: ['#9fd0c6', '#6fb3b3', '#4b9aa2', '#357f8c'],
		grass: ['#b9cc7c', '#a5bf6b', '#93b05e', '#80a052'],
		tuft: ['#6d9146', '#d2dd8f'],
		leaf: ['#4f8f4f', '#3a7746'],
		rugs: [
			['#e38fa3', '#fff3dc'],
			['#7fa86a', '#f8f0d0'],
			['#e9b9c4', '#fdf0e4'],
			['#8fb3b5', '#f3ecd8']
		],
		bloom: ['#f07f9c', '#ffc93c', '#8f6bb0', '#fffdf6', '#e8604c']
	},
	dusk: {
		sky: ['#17313f', '#2c5560', '#8a6f7a', '#eaa27c'],
		shore: ['#3d4a5a', '#2c3a4a'],
		sea: ['#4f7078', '#37596a', '#284658', '#1d3648'],
		grass: ['#5f7a54', '#54704c', '#496344', '#3e563c'],
		tuft: ['#34492f', '#7f9468'],
		leaf: ['#3f6044', '#304e3a'],
		bloom: ['#b5617a', '#c79a3f', '#6f5590', '#c9b8a8', '#a84a42']
	},
	cuts: {
		cocky: [
			34,
			26,
			14,
			18,
			() => {
				poly(
					[
						[-13, 2],
						[-4, -5],
						[7, -7],
						[11, -4],
						[6, 1],
						[-4, 4]
					],
					'#fffdf6'
				);
				blob(10, -6, 4.4, 4, '#fffdf6');
				poly(
					[
						[8, -9],
						[6, -16],
						[10, -12],
						[11, -17],
						[13, -10]
					],
					'#ffd84a'
				);
				poly(
					[
						[13, -6],
						[17, -4],
						[13, -2]
					],
					'#4a4644'
				);
				blob(11, -6.5, 0.9, 0.9, '#1d1316');
			}
		],
		wing: [
			16,
			26,
			8,
			23,
			() => {
				poly(
					[
						[-6, 1],
						[6, 1],
						[3, -18],
						[-3, -21],
						[-7, -14]
					],
					'#fffdf6'
				);
				poly(
					[
						[-5, -12],
						[-3, -20],
						[2, -17]
					],
					'#ffe58a'
				);
			}
		],
		perch: [
			24,
			34,
			12,
			30,
			() => {
				poly(
					[
						[-5, 0],
						[-8, -10],
						[-4, -19],
						[4, -20],
						[7, -10],
						[4, 0]
					],
					'#fffdf6'
				);
				poly(
					[
						[-6, -9],
						[-1, -12],
						[1, -1],
						[-4, 1]
					],
					'#ece4d2'
				);
				blob(3, -21, 5.6, 5.2, '#fffdf6');
				poly(
					[
						[1, -25],
						[-3, -31],
						[3, -28],
						[2, -33],
						[7, -26]
					],
					'#ffd84a'
				);
				poly(
					[
						[7, -22],
						[11.5, -19.5],
						[7, -17.5]
					],
					'#4a4644'
				);
				blob(4.5, -22, 1.1, 1.1, '#1d1316');
			}
		]
	},
	back(k) {
		sky(k, 96, 34);
		up(k, [
			[150, 8, 0.7],
			[290, 12, 0.7]
		]);
		k.strip(66, (x) => -5 * Math.sin(x * 0.05 + 2), P.shore[0], 92);
		k.strip(78, k.wave(0, 21, 4), P.sea[0], 120);
		/* Each sail: the tiled back, its ribs, and the glass under its lip */
		const a = P.night ? '#f0dcc6' : '#fffaf0',
			b = P.night ? '#b99a92' : '#e9dfca',
			shell = (x: number, y: number, w: number, h: number, c: string) => {
				poly(
					[
						[x + w * 0.52, y],
						[x + w * 0.7, y - h * 0.86],
						[x + w * 0.93, y - h * 0.4],
						[x + w * 1.02, y]
					],
					lit('#8a6a58')
				);
				g.beginPath();
				g.moveTo(x, y);
				g.bezierCurveTo(x + w * 0.02, y - h * 0.5, x + w * 0.3, y - h * 0.92, x + w * 0.86, y - h);
				g.bezierCurveTo(x + w * 0.66, y - h * 0.68, x + w * 0.6, y - h * 0.3, x + w * 0.66, y);
				g.closePath();
				fill(c);
				flat(() => {
					g.beginPath();
					for (const [u, v] of [
						[0.06, 0.4],
						[0.2, 0.66],
						[0.4, 0.85],
						[0.62, 0.95]
					]) {
						g.moveTo(x + w * 0.6, y);
						g.quadraticCurveTo(x + (w * (u + 0.62)) / 2.1, y - h * v * 0.55, x + w * u, y - h * v);
					}
					line('rgb(150 120 100 / .5)', 0.8);
				});
			};
		shell(256, 86, -34, 30, b);
		shell(236, 86, 32, 28, b);
		shell(208, 86, 40, 40, b);
		shell(186, 86, 44, 52, b); // the smaller hall, behind
		box(98, 84, 196, 7, 1, P.night ? '#7b5a5a' : '#d6a88c');
		box(90, 89, 212, 9, 1, P.night ? '#66494e' : '#c08f78');
		flat(() => {
			g.fillStyle = 'rgb(90 50 40 / .22)';
			for (let x = 96; x < 298; x += 6) g.fillRect(x, 91, 1.2, 6);
		});
		shell(136, 85, -30, 30, a);
		shell(192, 85, 46, 40, a);
		shell(156, 85, 58, 58, a);
		shell(120, 85, 66, 76, a);
		k.strip(98, k.wave(6, 26, 5), P.sea[1], 126);
	},
	live(t) {
		const [x, f] = pace(t, 8, 10, 380, 60);
		show('yacht', x, 105 + Math.sin(t) * 1.2, Math.sin(t * 1.1) * 0.06, f * 0.7, 0.7);
	},
	front(k) {
		k.strip(108, k.wave(18, 30, 6), P.sea[2], 135);
		hedge(k, 124, P.leaf[1], 10);
		palm(52, 132, 54, -0.08);
		palm(326, 134, 62, 0.1);
		hedge(k, 134, P.leaf[0], 8, 142);
		pen.lift = 1;
		for (let x = k.x0 + 4, i = 0; x < k.x1; x += 13, i++) {
			const y = 135 - (i % 3) * 3;
			blob(x, y, 4.6, 4.2, P.bloom[(i * 3) % 5]);
			blob(x, y, 1.6, 1.5, i % 2 ? '#ffe2a0' : '#5a3d30');
		}
		if (P.night) {
			const rnd = seeded(8);
			for (let i = 0; i < 90; i++) {
				const x = k.x0 + rnd() * k.w,
					y = 117 + rnd() * 16;
				halo(x, y, 8, 0.75);
				flat(() => blob(x, y, 1.4, 1.4, ['#fff3c0', '#ffd0e0', '#d6f0ff'][i % 3]));
			}
		}
	},
	near(t) {
		for (let i = 0; i < 3; i++) {
			const p = pass1(t, 14, 6, i * 0.7);
			if (p === null) continue;
			const x = mix(-40, W + 40, p),
				y = 34 + i * 13 + Math.sin(t * 2 + i) * 5;
			show('wing', x - 2, y - 2, 0, 0.8, 0.8 * Math.sin(t * 13 + i));
			show('cocky', x, y, -0.06, 0.8);
		}
		show('perch', 88, 118, Math.sin(t * 6) * (Math.sin(t * 0.8) > 0.4 ? 0.14 : 0.02), 0.9);
		show(
			'perch',
			304,
			120,
			Math.sin(t * 5) * (Math.sin(t * 0.7 + 2) > 0.4 ? 0.14 : 0.02),
			-0.8,
			0.8
		);
	},
	decor(k) {
		for (const [x, y, w, r] of [
			[212, 196, 58, 0.06],
			[28, 218, 40, -0.1],
			[212, 612, 0, 0],
			[330, 566, 66, -0.05]
		])
			if (w)
				at(
					x,
					y,
					() => {
						blob(0, 0, w, 13, P.night ? '#4a3a30' : '#8a6748');
						for (let i = 0; i < w / 2.6; i++) {
							const a = i * 2.4,
								q = Math.sqrt((i + 0.5) / (w / 2.6));
							blob(Math.cos(a) * q * (w - 6), Math.sin(a) * q * 9 - 2, 4, 3.6, P.bloom[i % 5]);
							blob(Math.cos(a) * q * (w - 6), Math.sin(a) * q * 9 - 2, 1.4, 1.2, '#ffe2a0');
						}
					},
					r
				);
		tufts(k, 26);
		daisies(k, 8, P.night ? '#a87a8c' : '#f592b3');
	},
	start(s) {
		s.sps.push({ x: 62, y: 410, a: 1, w: 1.5 });
		s.gard = { x: 210, y: 350, i: 0, walk: 0, t: 1.5, face: 1, busy: false, say: 0 };
	},
	step(s, dt) {
		const o = s.gard;
		if (!o) return;
		const b = s.b,
			beat = [
				[320, 350],
				[200, 570],
				[90, 590],
				[210, 350]
			],
			[x, y] = beat[o.i],
			near = Math.hypot(b.x - o.x, b.y - o.y);
		o.t -= dt;
		o.say -= dt;
		if (o.busy) {
			o.face = Math.sign(b.x - o.x) || 1;
			const dx = b.x - o.x,
				dy = b.y - o.y,
				d = Math.hypot(dx, dy) || 1;
			if (d < 128 && b.stun <= 0) {
				b.vx += (dx / d) * 640 * dt;
				b.vy += (dy / d) * 330 * dt;
				b.leanV += o.face * 7 * dt;
			}
			if (o.t < 0) {
				o.busy = false;
				o.t = 2.2;
			}
		} else {
			const dx = x - o.x,
				dy = y - o.y,
				d = Math.hypot(dx, dy) || 1;
			o.x += (dx / d) * 52 * dt;
			o.y += (dy / d) * 52 * dt;
			o.walk += dt * 9;
			if (Math.abs(dx) > 5) o.face = Math.sign(dx);
			if (d < 5) o.i = (o.i + 1) % 4;
			if (o.t < 0 && near < 108) {
				o.busy = true;
				o.t = 1.35;
				o.say = 1.2;
				play('blower');
			}
		}
	},
	list(s, t, list) {
		const o = s.gard;
		if (!o) return;
		list.push([
			o.y,
			() => {
				shade(o.x, o.y, 17, 6, 60);
				inked(77, () => {
					at(o.x, o.y, () => drawGardener(o, t), 0, o.face, 1);
					if (o.busy)
						for (let i = 0; i < 9; i++) {
							const k = (t * 2.4 + i / 9) % 1,
								a = Math.atan2(s.b.y - 26 - (o.y - 24), s.b.x - o.x) + ((i * 0.37) % 0.6) - 0.3;
							at(
								o.x + o.face * 34 + Math.cos(a) * k * 96,
								o.y - 24 + Math.sin(a) * k * 96,
								() =>
									poly(
										[
											[-4.5, 0],
											[0, -2.6],
											[5, 0],
											[0, 2.6]
										],
										['#93b05e', '#e9b04f', '#fff8e8'][i % 3]
									),
								t * 12 + i
							);
						}
				});
				if (o.say > 0) bubble(o.x, o.y - 80, 'Off the grass!');
			}
		]);
	},
	bed: 'birds',
	calls: [
		['cocky', 7],
		['chirp', 3]
	]
};
