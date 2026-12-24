/** Skies, trees, hedges, water and lights: what more than one place is built from. */
import { P, at, blob, box, fill, g, line, lower, pen, poly, raise, shade } from './scissors.js';
import { show } from './stage.js';
import { TAU, W, mix, seeded } from './state.js';
import type { Cut, Draw, Kit, Point } from './types.js';

export function sky(k: Kit, sx = 284, sy = 38) {
	g.fillStyle = P.sky[0];
	g.fillRect(k.x0, k.y0, k.w, 142 - k.y0);
	for (const [r, i] of [
		[210, 1],
		[140, 2],
		[78, 3]
	])
		blob(sx, sy + 6, r, r * 0.8, P.sky[i]); // it goes out in rings from the sun
	blob(sx, sy, 20, 20, P.moon ?? P.sun);
	if (P.moon) {
		pen.pass = 0;
		for (const [x, y, r] of [
			[-6, -5, 4],
			[5, 2, 5.4],
			[-4, 8, 3]
		])
			blob(sx + x, sy + y, r, r, 'rgb(120 116 130 / .22)');
		pen.pass = 2;
	}
}
export function cloud(k: Kit, x: number, y: number, s = 1) {
	g.beginPath();
	g.moveTo(x, k.y0 - 5);
	g.lineTo(x, y);
	line(P.ink + '55', 0.8);
	at(
		x,
		y,
		() => {
			g.beginPath();
			g.moveTo(-24, 9);
			g.arc(-15, 3, 9, Math.PI * 0.8, Math.PI * 1.7);
			g.arc(0, -2, 12, Math.PI * 1.1, Math.PI * 1.9);
			g.arc(15, 3, 9, Math.PI * 1.4, Math.PI * 0.2);
			g.closePath();
			fill(P.cloud);
		},
		0,
		s
	);
}
export function stars(spots: number[][]) {
	for (const [x, y] of spots)
		poly(
			[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => {
				const a = (i / 10) * TAU - 1.57,
					r = i % 2 ? 1.6 : 3.8;
				return [x + Math.cos(a) * r, y + Math.sin(a) * r];
			}),
			'#ffdf9f'
		);
}
export const up = (
	k: Kit,
	clouds: number[][],
	st = [
		[150, 2],
		[196, 20],
		[96, 14],
		[236, -4],
		[40, 6]
	]
) => (P.night ? stars(st) : clouds.forEach((c) => cloud(k, c[0], c[1], c[2])));
export const lit = (c: string) => (P.night ? '#ffcf87' : c);
/** A round tree, a palm and a gum */
export function tree(x: number, y: number, s: number, a: string, b: string, trunk = '#7a5238') {
	at(
		x,
		y,
		() => {
			poly(
				[
					[-3, 0],
					[3.5, 0],
					[2, -22],
					[-2, -22]
				],
				trunk
			);
			blob(-9, -25, 12, 10, a);
			blob(10, -26, 12, 10, a);
			blob(0, -34, 14, 12, b);
		},
		0,
		s
	);
}
export function palm(x: number, y: number, h: number, lean = 0.1) {
	at(
		x,
		y,
		() => {
			for (let i = 0; i < h; i += 7)
				box(
					-2.6 + (i / h) * 0.6,
					-i - 7,
					5.2 - (i / h) * 1.4,
					7.6,
					0.6,
					i % 14 ? (P.trunk ?? '#a97c55') : '#8f6543'
				);
			at(0, -h, () => {
				for (const [r, l] of [
					[-1.9, 21],
					[-1.35, 23],
					[-0.7, 21],
					[0, 18],
					[0.7, 21],
					[1.35, 23],
					[1.9, 21]
				])
					at(
						0,
						0,
						() =>
							poly(
								[
									[-1, 0],
									[-4.4, -l * 0.55],
									[0, -l],
									[4.4, -l * 0.55],
									[1, 0]
								],
								r % 1.4 ? P.leaf[0] : P.leaf[1]
							),
						r
					);
				blob(0, 0, 3.4, 3, '#8a5a34');
			});
		},
		lean
	);
}
/** A soft clump: blossom, or a big shady tree */
export function puffs(x: number, y: number, r: number, c: string) {
	g.beginPath();
	for (let i = 0; i < 9; i++) {
		const a = (i / 9) * TAU + 0.3,
			q = r * 0.72;
		g.moveTo(x + Math.cos(a) * q * 1.12 + r * 0.42, y + Math.sin(a) * q * 0.66);
		g.arc(
			x + Math.cos(a) * q * 1.12,
			y + Math.sin(a) * q * 0.66,
			r * (0.36 + (i % 3) * 0.05),
			0,
			TAU
		);
	}
	raise();
	g.fillStyle = c;
	g.fill();
	lower();
	blob(x, y, r * 0.98, r * 0.66, c);
	flat(() => {
		for (let i = 0; i < 5; i++)
			blob(
				x + Math.cos(i * 2.4) * r * 0.6,
				y - r * 0.1 + Math.sin(i * 2.4) * r * 0.34,
				r * 0.2,
				r * 0.13,
				'rgb(255 255 255 / .14)'
			);
	});
}
/** Leaves that hang in a ragged clump, with sky between them. */
export function clump(x: number, y: number, r: number, c: string) {
	const p: Point[] = [];
	for (let i = 0; i < 15; i++) {
		const a = (i / 15) * TAU,
			low = Math.sin(a) > 0.2,
			q = r * (i % 2 ? 0.7 : 1) * (low && i % 2 === 0 ? 1.18 : 1);
		p.push([x + Math.cos(a) * q * 1.15, y + Math.sin(a) * q * 0.72]);
	}
	poly(p, c);
}
/** A gum: a pale trunk that forks, and those. */
export function gum(x: number, y: number, h: number, s = 1) {
	at(
		x,
		y,
		() => {
			const b = P.bark ?? '#efe3d0';
			poly(
				[
					[-3.4, 0],
					[4, 0],
					[2, -h * 0.45],
					[9, -h * 0.82],
					[6.5, -h * 0.84],
					[0, -h * 0.55],
					[-7, -h],
					[-9.5, -h * 0.98],
					[-2.4, -h * 0.46]
				],
				b
			);
			pen.pass = 0;
			for (const [u, v] of [
				[-1, 0.12],
				[1, 0.26],
				[0, 0.38]
			])
				box(u, -h * v - 5, 1.6, 9, 0.6, 'rgb(150 110 90 / .4)');
			pen.pass = 2;
			for (const [u, v, r, c] of [
				[-15, 0.94, 12, 1],
				[12, 0.8, 11, 1],
				[-5, 1.06, 13, 0],
				[17, 0.93, 9, 0],
				[-20, 0.78, 7, 0],
				[4, 0.9, 8, 1]
			])
				clump(u, -h * v, r, P.leaf[c]);
		},
		0,
		s,
		1
	);
}
export function hedge(k: Kit, y: number, c: string, r = 9, to = 140) {
	g.beginPath();
	g.moveTo(k.x0 - 9, to);
	g.lineTo(k.x0 - 9, y);
	for (let x = k.x0 - 9; x < k.x1 + 9; x += r * 1.7) g.arc(x + r * 0.85, y, r, Math.PI, 0);
	g.lineTo(k.x1 + 9, to);
	g.closePath();
	fill(c);
}
export function lake(k: Kit, y: number, to: number, n = 3) {
	for (let i = 0; i < n; i++)
		k.strip(
			mix(y, to, i / n),
			k.wave(i * 11, 24 + i * 4, 3 + i),
			P.sea[Math.min(3, i + 1)],
			to + 8
		);
}
/** Letterbox windows down a tower */
export function tower(x: number, y: number, w: number, h: number, c: string, win = 1) {
	box(x, y - h, w, h, 0.6, c);
	if (!win) return;
	pen.pass = 0;
	g.fillStyle = lit('rgb(255 250 236 / .55)');
	for (let v = y - h + 5; v < y - 6; v += 6)
		for (let u = x + 3; u < x + w - 3; u += 5)
			if (((u * 7 + v * 3) | 0) % (P.night ? 3 : 4)) g.fillRect(u, v, 2.4, 3.2);
	pen.pass = 2;
}
/** What's scattered about: bits of anything, not on the rugs' middles */
export function scatter(
	k: Kit,
	n: number,
	f: (x: number, y: number, rnd: () => number, i: number) => void,
	seed = 3
) {
	const rnd = seeded(seed);
	for (let i = 0; i < n; i++) f(k.x0 + 8 + rnd() * (k.w - 16), 160 + rnd() * (k.h - 70), rnd, i);
}
export const tufts = (k: Kit, n = 34) =>
	scatter(
		k,
		n,
		(x, y, r, i) => {
			const c = P.tuft[i % 4 ? 0 : 1];
			for (const [a, l] of [
				[-0.5, 7],
				[0, 10],
				[0.5, 7]
			])
				at(
					x,
					y,
					() =>
						poly(
							[
								[-1.8, 0],
								[1.8, 0],
								[0, -l]
							],
							c
						),
					a
				);
		},
		7
	);
export const daisies = (k: Kit, n = 9, c = P.night ? '#b9a58c' : '#fdf3df') =>
	scatter(
		k,
		n,
		(x, y) => {
			for (let i = 0; i < 5; i++)
				blob(x + Math.cos(i * 1.257) * 3, y + Math.sin(i * 1.257) * 2.6, 2.2, 2, c);
			blob(x, y, 1.6, 1.6, '#e8ab45');
		},
		11
	);
export const leaves = (k: Kit, n: number, cs: string[], seed = 5) =>
	scatter(
		k,
		n,
		(x, y, r, i) =>
			at(
				x,
				y,
				() =>
					poly(
						[
							[-4, 0],
							[0, -2.4],
							[4.4, 0],
							[0, 2.4]
						],
						cs[i % cs.length]
					),
				r() * 6
			),
		seed
	);
export const path = (k: Kit, y: number, h: number, c: string, edge: string) => {
	k.strip(y - h / 2 - 2, (x) => Math.sin(x * 0.05) * 0.8, edge, y + h / 2 + 2);
	k.strip(y - h / 2, (x) => Math.sin(x * 0.05) * 0.8, c, y + h / 2);
};

/* ---------- Pieces that move, shared by more than one place ---------- */
/** There and back again, facing the way it's going: [x, facing] */
export const pace = (t: number, speed: number, a: number, b: number, off = 0) => {
	const L = b - a,
		u = (((t * speed + off) % (2 * L)) + 2 * L) % (2 * L);
	return u < L ? [a + u, 1] : [b - (u - L), -1];
};
/** Across the sky or the horizon every so often: 0 to 1, or null while it's away */
export const pass1 = (t: number, every: number, takes: number, off = 0) => {
	const u = (((t + off) % every) + every) % every;
	return u < takes ? u / takes : null;
};
export const flat = (f: Draw) => {
	const keep = pen.pass;
	pen.pass = 0;
	f();
	pen.pass = keep;
};
export const CUTS: Record<string, Cut> = {
	yacht: [
		34,
		44,
		17,
		40,
		() => {
			poly(
				[
					[-13, -5],
					[14, -5],
					[9, 2],
					[-9, 2]
				],
				'#fff8e8'
			);
			box(-0.8, -36, 1.8, 32, 0.3, '#8f6543');
			poly(
				[
					[2, -7],
					[2, -35],
					[14, -7]
				],
				P.night ? '#d9b39a' : '#fffaf0'
			);
			poly(
				[
					[-2.4, -7],
					[-2.4, -30],
					[-11, -7]
				],
				'#e8604c'
			);
		}
	],
	gull: [
		30,
		18,
		15,
		10,
		() => {
			poly(
				[
					[-12, -4],
					[-5, -7],
					[0, -2],
					[5, -7],
					[12, -4],
					[5, -3],
					[1, 2],
					[-1, 2],
					[-5, -3]
				],
				P.night ? '#c9b8c0' : '#fffdf6'
			);
			poly(
				[
					[-12, -4],
					[-8, -5.8],
					[-8, -3.6]
				],
				'#5d676b'
			);
			poly(
				[
					[12, -4],
					[8, -5.8],
					[8, -3.6]
				],
				'#5d676b'
			);
		}
	],
	mist: [
		250,
		30,
		125,
		18,
		() => {
			g.beginPath();
			g.moveTo(-118, 6);
			for (const [x, r] of [
				[-84, 15],
				[-46, 20],
				[2, 24],
				[48, 19],
				[86, 14]
			])
				g.arc(x, 4, r * 0.62, Math.PI, 0);
			g.quadraticCurveTo(122, 8, 96, 8);
			g.lineTo(-100, 8);
			g.closePath();
			fill(P.fog ?? '#fff');
		}
	]
};
export function gulls(t: number, n: number, y: number, speed = 16) {
	for (let i = 0; i < n; i++) {
		const [x] = pace(t, speed + i * 4, -40, W + 40, i * 170);
		show(
			'gull',
			x,
			y + i * 9 + Math.sin(t * 1.3 + i * 2) * 5,
			0,
			0.6 + i * 0.08,
			(0.6 + i * 0.08) * (0.55 + 0.45 * Math.sin(t * 5 + i))
		);
	}
}

/* ---------- Lights for after dark ---------- */
export const halo = (x: number, y: number, r: number, a = 0.5) => {
	const q = g.createRadialGradient(x, y, 2, x, y, r);
	q.addColorStop(0, `rgb(255 200 120 / ${a})`);
	q.addColorStop(1, 'rgb(255 180 100 / 0)');
	g.fillStyle = q;
	g.fillRect(x - r, y - r, r * 2, r * 2);
};
export const rope = (k: Kit, f: (x: number) => number, c = '#241720') => {
	g.beginPath();
	for (let x = k.x0; x <= k.x1; x += 4) g.lineTo(x, f(x));
	line(c, 1.2);
};
export const LAMPS = {
	paper(k: Kit, cs = ['#ffb35e', '#f07f5c', '#ffd98a', '#ee9a86']) {
		const y = (x: number) => 146 + 15 * Math.sin(((x - k.x0) / k.w) * Math.PI * 3) ** 2;
		rope(k, y);
		let i = 0;
		for (let x = k.x0 + 22; x < k.x1; x += 44, i++) {
			halo(x, y(x) + 13, 46);
			box(x - 4, y(x) + 1, 8, 3, 0.5, '#5a3a3a');
			blob(x, y(x) + 13, 10, 9.5, cs[i % cs.length]);
			flat(() => {
				for (const u of [-5, 0, 5]) {
					g.beginPath();
					g.ellipse(x, y(x) + 13, Math.abs(u) || 0.3, 9, 0, 0, TAU);
					line('rgb(120 50 30 / .35)', 0.7);
				}
			});
			box(x - 4, y(x) + 21, 8, 3, 0.5, '#5a3a3a');
		}
	},
	red(k: Kit) {
		const y = (x: number) => 146 + 9 * Math.sin(((x - k.x0) / k.w) * Math.PI * 2) ** 2;
		rope(k, y);
		let i = 0;
		for (let x = k.x0 + 18; x < k.x1; x += 36, i++) {
			const c = i % 2 ? '#ffe9d6' : '#e8472a';
			halo(x, y(x) + 15, 40, 0.45);
			box(x - 5, y(x) + 1, 10, 3.4, 0.5, '#2b2527');
			box(x - 7.5, y(x) + 4, 15, 21, 6, c);
			flat(() => {
				for (let v = 8; v < 24; v += 4) box(x - 7, y(x) + v, 14, 0.8, 0, 'rgb(90 30 30 / .3)');
			});
			box(x - 5, y(x) + 24, 10, 3, 0.5, '#2b2527');
		}
	},
	globes(k: Kit) {
		for (const [o, n] of [
			[0, 2.5],
			[12, 3.5]
		]) {
			const y = (x: number) => 146 + o * 0.6 + 14 * Math.sin(((x - k.x0) / k.w) * Math.PI * n) ** 2;
			rope(k, y);
			for (let x = k.x0 + 10 + o; x < k.x1; x += 25) {
				halo(x, y(x) + 6, 26, 0.42);
				blob(x, y(x) + 6, 4.6, 5, '#fff0c0');
			}
		}
	},
	fairy() {
		for (const [x, y] of [
			[30, 214],
			[366, 372],
			[196, 470],
			[40, 610]
		]) {
			halo(x, y - 12, 44, 0.42);
			box(x - 1.2, y - 12, 2.4, 13, 0.3, '#5a4132');
			blob(x, y - 15, 6, 6.5, '#ffe2a0');
		}
	},
	posts() {
		for (const [x, y] of [
			[20, 214],
			[372, 214],
			[20, 420],
			[372, 392]
		]) {
			halo(x, y - 58, 74, 0.5);
			shade(x, y, 6, 2, 30);
			box(x - 1.8, y - 54, 3.6, 54, 0.5, '#2b3a35');
			box(x - 4, y - 3, 8, 4, 0.5, '#2b3a35');
			poly(
				[
					[x - 5, y - 54],
					[x + 5, y - 54],
					[x + 6.5, y - 66],
					[x - 6.5, y - 66]
				],
				'#ffe9a8'
			);
			poly(
				[
					[x - 8, y - 66],
					[x + 8, y - 66],
					[x, y - 73]
				],
				'#2b3a35'
			);
		}
	},
	torches() {
		for (const [x, y] of [
			[18, 260],
			[374, 250],
			[196, 330],
			[18, 560],
			[374, 590]
		]) {
			halo(x, y - 36, 62, 0.55);
			shade(x, y, 4, 2, 20);
			box(x - 1.4, y - 32, 2.8, 33, 0.4, '#a97c55');
			poly(
				[
					[x - 4.5, y - 38],
					[x + 4.5, y - 38],
					[x + 2.6, y - 30],
					[x - 2.6, y - 30]
				],
				'#5a4132'
			);
			poly(
				[
					[x - 4, y - 38],
					[x - 3, y - 45],
					[x, y - 51],
					[x + 3.4, y - 44],
					[x + 4, y - 38]
				],
				'#ff8a3c'
			);
			poly(
				[
					[x - 2, y - 38],
					[x, y - 45],
					[x + 2, y - 38]
				],
				'#ffe08a'
			);
		}
	},
	storm() {
		for (const [x, y] of [
			[196, 250],
			[30, 380],
			[364, 420],
			[120, 590]
		]) {
			halo(x, y - 9, 66, 0.55);
			shade(x, y, 7, 3, 14);
			box(x - 6, y - 3, 12, 4, 1, '#c9352f');
			box(x - 5, y - 16, 10, 13, 2, '#ffe9a8');
			poly(
				[
					[x - 1.8, y - 5],
					[x, y - 12],
					[x + 1.8, y - 5]
				],
				'#ff9a3c'
			);
			box(x - 6, y - 20, 12, 4.5, 1, '#c9352f');
			g.beginPath();
			g.arc(x, y - 20, 6, Math.PI, 0);
			line('#8a8f8c', 1.2);
		}
	}
};

/** A light colour, once the sun's gone */
export const mixed = (c: string) => {
	const n = parseInt(c.slice(1), 16),
		f = (s: number, d: number) =>
			Math.round(((n >> s) & 255) * 0.5 + d * 0.5)
				.toString(16)
				.padStart(2, '0');
	return '#' + f(16, 58) + f(8, 36) + f(0, 58);
};
export type LampId = keyof typeof LAMPS;
