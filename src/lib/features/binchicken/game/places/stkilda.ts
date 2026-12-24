import { GO_SECONDS } from '../../picnic.js';
import { play, say } from '../go.js';
import { daisies, flat, lit, pace, palm, pass1, sky, tufts, up } from '../scenery.js';
import { P, at, blob, box, fill, g, line, poly } from '../scissors.js';
import { show } from '../stage.js';
import { H, W, clamp, game, mix } from '../state.js';
import { windBits, windy } from '../trouble.js';
import type { Place } from '../types.js';

export const stkilda: Place = {
	layout: 1,
	lamps: 'globes',
	bin: 'steel',
	pack: 'sou',
	props: ['footy', 'brolly', 'coffee'],
	focus: 200,
	day: {
		sky: ['#9fc4cf', '#bdd3cb', '#e0dfc0', '#f7ebc2'],
		sea: ['#9cc4c4', '#7badb4', '#5f97a4', '#4a8092'],
		grass: ['#c0cb84', '#aebd74', '#9cae67', '#8b9e5a'],
		tuft: ['#788d4a', '#d9e09a'],
		leaf: ['#6b9a55', '#4f8046'],
		rugs: [
			['#38558a', '#f3ead2'],
			['#c9504a', '#f7e8d2'],
			['#5f8f7a', '#efe8d0'],
			['#e0a440', '#f8eccb']
		]
	},
	dusk: {
		sky: ['#3a2b55', '#7c4a72', '#d0705f', '#f9b45c'],
		sea: ['#c98a7a', '#8f6a80', '#5f5578', '#40456a'],
		leaf: ['#4a6048', '#3a4f3e']
	},
	cuts: {
		tram: [
			130,
			52,
			65,
			46,
			() => {
				box(-58, -34, 116, 31, 4, '#3f7f4a');
				box(-58, -21, 116, 8, 0, '#fff3dc');
				box(-58, -13, 116, 2.4, 0, '#ffc93c');
				for (let x = -52; x < 50; x += 15) box(x, -31, 11.5, 10, 1, lit('#a9cdd2'));
				for (const x of [-32, 13]) box(x, -31, 10, 26, 0.6, '#2f6338');
				box(-60, -37, 120, 5, 2, '#d5dcde');
				for (const x of [-38, -26, 26, 38]) blob(x, -2, 4, 4, '#33302f');
				g.beginPath();
				g.moveTo(-8, -37);
				g.lineTo(6, -45);
				line('#5d676b', 1.5);
				blob(56, -10, 2, 2, '#ffe9a8');
			}
		],
		penguin: [
			20,
			24,
			10,
			21,
			() => {
				blob(-2.5, 0, 2.8, 1.5, '#f0a53a');
				blob(2.5, 0, 2.8, 1.5, '#f0a53a');
				blob(0, -7, 5.6, 7.5, '#33507a');
				blob(1.5, -6, 3.6, 5.6, '#fffdf6');
				blob(0.5, -15, 4.2, 3.9, '#33507a');
				poly(
					[
						[4, -16],
						[8.5, -14.5],
						[4, -13.5]
					],
					'#33302f'
				);
				blob(2, -15.5, 0.9, 0.9, '#fffdf6');
				poly(
					[
						[-4, -11],
						[-7.5, -4],
						[-3, -5]
					],
					'#24406a'
				);
			}
		],
		squall: [
			260,
			60,
			130,
			30,
			() => {
				g.beginPath();
				g.moveTo(-120, 14);
				for (const [x, r] of [
					[-92, 24],
					[-52, 30],
					[-6, 34],
					[42, 30],
					[84, 26]
				])
					g.arc(x, 8, r * 0.8, Math.PI, 0);
				g.quadraticCurveTo(126, 16, 104, 18);
				g.lineTo(-108, 18);
				g.closePath();
				fill(P.night ? '#1c2036' : '#4f6070');
			}
		]
	},
	back(k) {
		sky(k, 262, 40);
		up(k, [
			[122, 10, 0.9],
			[232, 0, 0.7]
		]);
	},
	/* The sky has seasons too */
	live(t, s) {
		const q = s?.mood ?? [0, 0, 0, 0];
		if (q[1] > 0.01) {
			g.globalAlpha = q[1] * 0.6;
			g.fillStyle = P.night ? '#8a4a3a' : '#e9a25a';
			g.fillRect(-90, -120, W + 180, 220);
		}
		if (q[2] > 0.01) {
			g.globalAlpha = q[2] * 0.86;
			g.fillStyle = P.night ? '#262a42' : '#6a7f92';
			g.fillRect(-90, -120, W + 180, 220);
			g.globalAlpha = 1;
			for (const [x, y, v] of [
				[90, 10, 9],
				[300, 24, -7],
				[190, -6, 6]
			])
				show('squall', x + Math.sin(t * 0.4 + x) * v * 2, mix(-90, y, q[2]), 0, 1);
		}
		if (q[3] > 0.01)
			flat(() => {
				g.globalAlpha = q[3] * 0.85;
				['#e8604c', '#ffb02e', '#ffe58a', '#6db36a', '#4f8fc0', '#8f6bb0'].forEach((c, i) => {
					g.beginPath();
					g.arc(150, 96, 92 - i * 5, Math.PI * 1.02, Math.PI * 1.98);
					g.strokeStyle = c;
					g.lineWidth = 5;
					g.stroke();
				});
			});
		g.globalAlpha = 1;
	},
	front(k) {
		k.strip(80, (x) => -2 * Math.sin(x * 0.04), P.shore[0], 92);
		k.strip(84, k.wave(0, 22, 3), P.sea[0], 112);
	},
	near(t) {
		for (const [i, o] of [
			[0, 20],
			[1, 90]
		]) {
			const [x, f] = pace(t, 4 + i, 112 + i * 124, 164 + i * 90, o);
			show('yacht', x, 95 + Math.sin(t * 1.3 + i) * 1.2, Math.sin(t + i) * 0.06, f * 0.64, 0.64);
		}
	},
	lip(k) {
		k.strip(95, k.wave(9, 26, 4), P.sea[1], 124);
		for (let x = 186; x < k.x1 + 6; x += 13)
			box(x, 99, 3, 15, 0.4, P.night ? '#4d3a40' : '#7a5a4a');
		box(172, 95, k.x1 - 160, 6, 0.6, P.night ? '#7d6255' : '#c79a6e');
		at(204, 96, () => {
			box(-25, -20, 50, 20, 1, '#fbf0d9');
			for (let i = -20; i < 20; i += 10) box(i, -15, 6, 10, 0.5, lit('#8fb3b5'));
			poly(
				[
					[-30, -19],
					[30, -19],
					[21, -30],
					[-21, -30]
				],
				'#b5523c'
			);
			box(-9, -42, 18, 13, 1, '#fbf0d9');
			box(-5.5, -39, 4, 7, 0.4, lit('#8fb3b5'));
			box(1.5, -39, 4, 7, 0.4, lit('#8fb3b5'));
			poly(
				[
					[-13, -41],
					[13, -41],
					[0, -55]
				],
				'#b5523c'
			);
			g.beginPath();
			g.moveTo(0, -54);
			g.lineTo(0, -64);
			line('#5a4a4a', 1.4);
		});
		k.strip(108, k.wave(3, 30, 5), P.sea[2], 130);
		box(k.x0 - 9, 125, k.w + 18, 17, 0, P.wall[1]);
		for (let x = k.x0; x < k.x1; x += 19) box(x, 117, 3, 12, 0.6, '#fff3dc');
		box(k.x0 - 9, 116, k.w + 18, 3.2, 0.6, '#fff3dc');
		palm(104, 143, 72, -0.06);
		palm(268, 143, 66, 0.07);
		palm(46, 143, 80, -0.04);
		palm(338, 143, 78, 0.06);
	},
	under(s) {
		const p = pass1(game.tide, 12, 6.5, 4);
		if (p !== null) {
			const x = mix(-80, W + 80, p);
			show('tram', x, 143);
		}
		if (P.night)
			for (let i = 0; i < 5; i++) {
				const [x, f] = pace(game.tide, 9, 60, 330, i * 15);
				show('penguin', x, 160 + (i % 2) * 3, Math.sin(game.tide * 9 + i) * 0.16, f * 0.95, 0.95);
			}
		const q = s.mood ?? [];
		(
			[
				['rgb(255 214 110 / A)', 0.14, 0],
				['rgb(206 120 50 / A)', 0.15, 1],
				['rgb(52 84 120 / A)', 0.3, 2],
				['rgb(190 225 130 / A)', 0.16, 3]
			] as const
		).forEach(([c, a, i]) => {
			if ((q[i] ?? 0) > 0.02 && !(i === 0 && P.night)) {
				g.fillStyle = c.replace('A', (a * q[i]).toFixed(3));
				g.fillRect(-90, 137, W + 180, H + 60);
			}
		});
	},
	decor(k) {
		tufts(k, 30);
		daisies(k, 8);
	},
	start(s) {
		s.season = -1;
		s.mood = [1, 0, 0, 0];
	},
	step(s, dt) {
		const q = clamp(((GO_SECONDS - s.left) / 7.5) | 0, 0, 3);
		if (q !== s.season) {
			s.season = q;
			s.wind = null;
			say(196, 214, ['Summer', 'Autumn', 'Winter', 'Spring'][q], '#ffc46b', 30);
			if (q === 2) play('thunder');
		}
		s.mood = s.mood?.map((v, i) => v + ((i === q ? 1 : 0) - v) * Math.min(1, dt * 3));
		s.grip = q === 2 ? 0.3 : 1;
		if (q === 1) windy(s, dt, { first: 0.4, gap: 1.2, push: 7 });
		if (q === 3) windy(s, dt, { first: 0.8, gap: 0.9, push: 5.5 });
	},
	over(s, t) {
		if (s.season === 1) windBits(s, ['#d9782e', '#e9b04f', '#b5523c']);
		if (s.season === 3) windBits(s, ['#ffb3cc', '#fff8e8', '#a9cf7a']);
		if (s.season === 2)
			flat(() => {
				for (let i = 0; i < 70; i++) {
					const v = 560 + (i % 5) * 70,
						y = ((i * 61.8 + t * v) % 820) - 40;
					at(
						((i * 83.7) % 470) - 30 - y * 0.12,
						y,
						() => box(-1.2, -9, 2.4, 18, 0.8, i % 3 ? '#9fd0e4' : '#fff8e8'),
						0.12
					);
				}
			});
	},
	bed: 'wind',
	calls: [
		['gull', 5],
		['tram', 12]
	]
};
