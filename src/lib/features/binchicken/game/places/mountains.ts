import {
	clump,
	flat,
	gum,
	hedge,
	lit,
	pace,
	pass1,
	scatter,
	sky,
	stars,
	tufts
} from '../scenery.js';
import { P, at, blob, box, fill, g, line, onCanvas, pen, poly, texture } from '../scissors.js';
import { show } from '../stage.js';
import { TAU, W, clamp, game, mix } from '../state.js';
import type { Place, Point } from '../types.js';

/** A bank of fog, cut once and slid about: rolls of card, one in front of the next. */
function cutFog() {
	const c = document.createElement('canvas');
	c.width = 720;
	c.height = 360;
	onCanvas(c, () => {
		g.scale(3, 3);
		Object.assign(pen, { px: 1.6, pass: 2, soft: 2, lift: 1.4 });
		const roll = (y: number, rolls: Point[]) =>
			rolls.forEach(([x, r]) => {
				g.beginPath();
				g.ellipse(x, y, r * 1.12, r * 0.86, 0, 0, TAU);
				fill(P.fog);
			});
		roll(48, [
			[78, 24],
			[120, 32],
			[164, 24]
		]);
		roll(66, [
			[46, 20],
			[88, 28],
			[134, 32],
			[184, 24]
		]);
		roll(82, [
			[66, 18],
			[110, 24],
			[156, 21],
			[198, 14]
		]);
		texture(c, 1.3, 0.4);
	});
	return c;
}

export const mountains: Place = {
	layout: 0,
	lamps: 'storm',
	bin: 'log',
	pack: 'beanie',
	props: ['thermos', 'map', 'boots'],
	focus: 204,
	day: {
		sky: ['#8fb4cf', '#abc8d6', '#cbdcd8', '#ece9d2'],
		range: ['#a9c3d2', '#8aaec6', '#6d97b6', '#527fa2', '#3f698c'],
		rock: ['#d9945e', '#b5704a', '#edb582', '#8f5a42'],
		grass: ['#a9b77c', '#98a96f', '#879a63', '#768a57'],
		tuft: ['#5f7648', '#c6cf92'],
		leaf: ['#6f9a78', '#4f7c5f'],
		bark: '#efe6d6',
		fog: '#f4f6f1',
		rugs: [
			['#c9504a', '#f3e6cc'],
			['#3f6f8f', '#e9e6d6'],
			['#d9a545', '#f6eccb'],
			['#5f7f5f', '#e9e6cf']
		]
	},
	dusk: {
		sky: ['#141c38', '#233158', '#3f4f7c', '#7d86a8'],
		moon: '#f3efdc',
		range: ['#5a6890', '#48567e', '#38456c', '#2a365a', '#1f2a4a'],
		rock: ['#7a6478', '#5c4a62', '#9a8290', '#44384e'],
		grass: ['#4a5a58', '#40504f', '#374645', '#2e3c3c'],
		tuft: ['#25332f', '#6a7a72'],
		leaf: ['#34504c', '#263e3e'],
		bark: '#b9b4bc',
		fog: '#a9aec4',
		cast: 'rgb(8 10 24 / .4)',
		rugs: [
			['#7a4448', '#a39a98'],
			['#3a5672', '#9aa0a6'],
			['#8a7048', '#a8a08c'],
			['#46604f', '#9aa196']
		]
	},
	cuts: {
		cabin: [
			40,
			46,
			20,
			8,
			() => {
				box(-1.2, -6, 2.6, 12, 0.4, '#5d676b');
				box(-6, -7, 12, 3.4, 1, '#5d676b');
				box(-15, 5, 30, 22, 4, '#ffc93c');
				box(-12, 9, 24, 9, 1.5, lit('#dff0f2'));
				for (const x of [-4.5, 3.5]) box(x, 9, 1.4, 9, 0, '#d9a01f');
				box(-15, 21, 30, 3, 0, '#e8472a');
			}
		]
	},
	back(k) {
		sky(k, 292, 26);
		if (P.night)
			stars([
				[126, 4],
				[170, 14],
				[246, 0],
				[84, 10],
				[40, 2],
				[210, 22],
				[348, 6],
				[108, 26]
			]);
		P.range
			.slice(0, 3)
			.forEach((c, i) =>
				k.strip(
					42 + i * 14,
					(x) => -(8 - i) * Math.sin(x * (0.021 + i * 0.006) + i * 2) - 3 * Math.sin(x * 0.09 + i),
					c,
					112 + i * 4
				)
			);
	},
	live(t) {
		g.globalAlpha = 0.5;
		const x = ((t * 5) % 640) - 125;
		show('mist', x, 74, 0, 1, 0.7);
		show('mist', ((t * 5 + 330) % 640) - 125, 66, 0, 0.8, 0.5);
		g.globalAlpha = 1;
		g.beginPath();
		g.moveTo(-90, 34);
		g.quadraticCurveTo(120, 64, W + 90, 22);
		g.strokeStyle = P.night ? '#8a90a8' : '#4a5a66';
		g.lineWidth = 1;
		g.stroke();
		const [u] = pace(t, 11, 10, 370, 90),
			w = (u + 90) / 570;
		show(
			'cabin',
			u,
			(1 - w) ** 2 * 34 + 2 * (1 - w) * w * 64 + w * w * 22 + 5,
			Math.sin(t * 1.6) * 0.05,
			0.62
		);
	},
	front(k) {
		P.range
			.slice(3)
			.forEach((c, i) =>
				k.strip(
					82 + i * 14,
					(x) =>
						-(5 - i) * Math.sin(x * (0.039 + i * 0.006) + 6 + i * 2) -
						3 * Math.sin(x * 0.09 + i + 3),
					c,
					126 + i * 6
				)
			);
		const [a, b, c, d] = P.rock;
		/* One sister: broken ledges down both sides, a shadowed flank, bands of stone and cracks */
		const sister = (x: number, w: number, h: number) =>
			at(x, 136, () => {
				poly(
					[
						[-w, 0],
						[-w * 0.94, -h * 0.26],
						[-w * 0.72, -h * 0.3],
						[-w * 0.78, -h * 0.52],
						[-w * 0.55, -h * 0.56],
						[-w * 0.6, -h * 0.78],
						[-w * 0.34, -h * 0.83],
						[-w * 0.3, -h * 0.96],
						[w * 0.02, -h],
						[w * 0.3, -h * 0.94],
						[w * 0.28, -h * 0.8],
						[w * 0.52, -h * 0.75],
						[w * 0.5, -h * 0.55],
						[w * 0.74, -h * 0.5],
						[w * 0.7, -h * 0.28],
						[w * 0.95, -h * 0.22],
						[w, 0]
					],
					a
				);
				poly(
					[
						[w * 0.08, 0],
						[w * 0.14, -h * 0.5],
						[w * 0.04, -h * 0.99],
						[w * 0.3, -h * 0.94],
						[w * 0.28, -h * 0.8],
						[w * 0.52, -h * 0.75],
						[w * 0.5, -h * 0.55],
						[w * 0.74, -h * 0.5],
						[w * 0.7, -h * 0.28],
						[w * 0.95, -h * 0.22],
						[w, 0]
					],
					b
				);
				const keep = pen.lift;
				pen.lift = 0.3;
				for (const [v, u, q] of [
					[0.88, 0.3, c],
					[0.7, 0.5, c],
					[0.62, 0.52, d],
					[0.43, 0.7, c],
					[0.36, 0.68, d],
					[0.16, 0.86, c]
				] as const)
					poly(
						[
							[-w * u, -h * v],
							[w * u * 0.86, -h * v + 1.5],
							[w * u * 0.82, -h * v + 3.4],
							[-w * u * 0.96, -h * v + 2.2]
						],
						q
					);
				pen.lift = keep;
				flat(() => {
					g.beginPath();
					for (const [u, v, z] of [
						[-0.3, 0.8, 0.5],
						[0.06, 0.94, 0.72],
						[-0.1, 0.55, 0.2],
						[0.36, 0.7, 0.44],
						[-0.5, 0.42, 0.1],
						[0.42, 0.34, 0.06]
					]) {
						g.moveTo(w * u, -h * v);
						g.lineTo(w * u + 1.5, (-h * (v + z)) / 2);
						g.lineTo(w * u - 0.5, -h * z);
					}
					line('rgb(70 40 40 / .45)', 1);
				});
				for (const [u, v] of [
					[-0.05, 1],
					[0.18, 0.97],
					[-0.62, 0.55],
					[0.62, 0.5]
				])
					clump(w * u, -h * v - 2, 5, P.leaf[1]);
			});
		poly(
			[
				[88, 142],
				[108, 118],
				[130, 108],
				[150, 112],
				[156, 142]
			],
			b
		);
		sister(258, 25, 74);
		sister(218, 26, 90);
		sister(172, 30, 108);
		poly(
			[
				[270, 142],
				[282, 122],
				[306, 128],
				[330, 142]
			],
			a
		);
	},
	lip(k) {
		hedge(k, 129, P.leaf[1], 7, 142);
		hedge(k, 136, P.leaf[0], 9, 146);
		gum(66, 143, 92);
		gum(108, 143, 62, -0.8);
		gum(322, 143, 96, -1);
		gum(360, 143, 70);
		gum(20, 143, 72, -0.9);
	},
	near(t) {
		const p = pass1(t, 9, 5, 3);
		if (p !== null)
			for (let i = 0; i < 2; i++)
				show(
					'gull',
					mix(W + 30, -30, p) + i * 26,
					46 + i * 9 + Math.sin(t * 2 + i) * 4,
					0,
					0.6,
					0.6 * (0.5 + 0.5 * Math.sin(t * 6 + i))
				);
	},
	decor(k) {
		tufts(k, 40);
		scatter(
			k,
			9,
			(x, y, r) => {
				blob(x, y, 9 + r() * 6, 5, P.rock[1]);
				blob(x - 1, y - 2, 7, 3.4, P.rock[2]);
			},
			17
		);
		scatter(
			k,
			9,
			(x, y) => {
				for (const [a, l] of [
					[-0.4, 8],
					[0.1, 11],
					[0.5, 8]
				])
					at(
						x,
						y,
						() => {
							box(-0.6, -l, 1.2, l, 0.3, '#5f7648');
							blob(0, -l, 2.4, 2.2, '#ffd24a');
						},
						a
					);
			},
			23
		);
	},
	start(s) {
		s.fog = Array.from({ length: 6 }, (_, i) => ({
			x: (i % 2 ? W + 130 : -130) + (i % 2 ? 1 : -1) * i * 46,
			y: [262, 330, 452, 520, 395, 230][i],
			v: (i % 2 ? -1 : 1) * (44 + (i % 3) * 13),
			k: 0.78 + (i % 3) * 0.13,
			a: 1
		}));
	},
	step(s, dt) {
		for (const c of s.fog ?? []) {
			c.x += c.v * dt;
			if (c.v > 0 && c.x > W + 150) c.x = -150;
			if (c.v < 0 && c.x < -150) c.x = W + 150;
			c.a +=
				(clamp((Math.hypot((s.b.x - c.x) / 1.5, s.b.y - 26 - c.y) - 30) / 40, 0.08, 1) - c.a) *
				Math.min(1, dt * 7);
		}
	},
	over(s, t) {
		game.fog ??= cutFog();
		for (const c of s.fog ?? []) {
			g.globalAlpha = c.a;
			g.drawImage(
				game.fog,
				c.x - 120 * c.k,
				c.y - 62 * c.k + Math.sin(t + c.y) * 3,
				240 * c.k,
				120 * c.k
			);
		}
		g.globalAlpha = 1;
	},
	bed: 'wind',
	calls: [
		['whip', 6],
		['chirp', 5]
	]
};
