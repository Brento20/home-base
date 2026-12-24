import { foodOf } from '../food.js';
import { BINS } from './bins.js';
import { food } from './food-art.js';

import { ART } from './places/index.js';

import { P, at, blob, box, g, inked, line, pen, pin, poly, shade } from './scissors.js';
import { BIN, TAU, W, clamp, game, mix } from './state.js';
import { PRINTS, outfit } from './suitcase.js';
import type { Bird, Magpie, Nanna, Sprinkler, Toddler } from './types.js';

export function drawIbis(b: Bird, t: number) {
	shade(b.x, b.y, 24, 6.5, 62);
	inked(3, () => ibis(b, t));
	if (b.held) {
		const tip = beakTip(b);
		food(b.held.kind, tip.x, tip.y + 6, Math.sin(t * 22) * 0.35);
	}
}
function ibis(b: Bird, t: number) {
	const f = b.face,
		moving = Math.hypot(b.vx, b.vy),
		step = b.walk,
		by = b.y - 35 - Math.abs(Math.sin(step)) * Math.min(4, moving / 30);
	/* A strip of card from one joint to the next */
	const strut = (x: number, y: number, u: number, v: number, w: number, c: string) => {
		const a = Math.atan2(v - y, u - x),
			l = Math.hypot(u - x, v - y);
		at(x, y, () => box(-w * 0.45, -w / 2, l + w * 0.9, w, w * 0.5, c), a);
	};
	for (const k of [0, 1]) {
		const p = step + k * Math.PI,
			m = Math.min(1, moving / 60),
			sw = Math.sin(p) * m,
			up = Math.max(0, Math.cos(p)) * 9 * m,
			c = k ? '#d9785c' : '#b85c48';
		const hx = b.x - 2 * f + (k ? 4 : -4),
			fx = hx + sw * 14 * Math.sign(f || 1),
			fy = b.y - up + (k ? 1 : -1),
			kx = (hx + fx) / 2 - 7 * f,
			ky = (by + fy) / 2 + 6;
		poly(
			[
				[fx - 5 * f, fy + 2.5],
				[fx, fy - 2.5],
				[fx + 11 * f, fy + 1],
				[fx + 7 * f, fy + 3],
				[fx + 6 * f, fy + 6]
			],
			c
		);
		strut(kx, ky, fx, fy, 3.6, c);
		strut(hx, by + 8, kx, ky, 4, c);
		pin(kx, ky, 1.7);
	}
	at(
		b.x,
		by,
		() => {
			for (const [x, y, r, l] of [
				[-20, 7, 0.9, 19],
				[-21, 4, 0.58, 22],
				[-22, 1, 0.26, 21],
				[-21, -3, -0.06, 17]
			])
				at(
					x,
					y,
					() =>
						poly(
							[
								[2, -3.6],
								[-l, -3],
								[-l - 5, 0.6],
								[-l, 3],
								[2, 3.6]
							],
							P.coal
						),
					-r
				);
			poly(
				[
					[23, -9],
					[18, -15],
					[8, -19],
					[-6, -19],
					[-18, -14],
					[-28, -5],
					[-31, 1],
					[-25, 9],
					[-14, 15],
					[0, 17],
					[12, 14],
					[20, 7],
					[25, -1]
				],
				'#fbf0d9'
			);
			// Wing: feathers in rows, each its own snip
			const row = (y: number, n: number, x: number, c: string, l: number) => {
				for (let i = 0; i < n; i++)
					at(
						x - i * 6.4,
						y + i * 0.5,
						() =>
							poly(
								[
									[3.8, -5],
									[3.8, l - 3],
									[0.6, l],
									[-3, l - 2],
									[-3.8, -5]
								],
								c
							),
						0.62
					);
			};
			row(4, 5, 6, '#e3d0a8', 10);
			row(-3, 5, 8, '#f3e4c4', 11);
			poly(
				[
					[14, -9],
					[6, -15],
					[-10, -14],
					[-22, -6],
					[-16, -3],
					[0, -4],
					[12, -4]
				],
				'#fff8e8'
			);
			blob(13, 5, 5, 3.4, '#dcc08f'); // something from yesterday
			at(
				1,
				-9,
				() => {
					box(-7, -4.5, 14, 9.5, 1.5, '#f7a823');
					pen.pass = 0;
					g.fillStyle = P.ink;
					g.font = '700 7.5px "Geist Variable",sans-serif';
					g.textAlign = 'center';
					g.textBaseline = 'middle';
					if (f < 0) g.scale(-1, 1);
					g.fillText('074', 0, 0.7);
					pen.pass = 2;
				},
				-0.1
			);
			if (b.stun > 0 || b.flap > 0)
				at(
					-4,
					-6,
					() => {
						for (const k of [-0.7, -0.35, 0, 0.35])
							at(
								0,
								0,
								() =>
									poly(
										[
											[-4, 2],
											[-5, -26],
											[0, -33],
											[5, -26],
											[4, 2]
										],
										k > 0.2 ? '#e3d0a8' : '#fbf0d9'
									),
								k
							);
						pin(0, 0);
					},
					Math.sin(t * 40) * 0.7 - 0.2
				);
		},
		clamp(b.vx * 0.0005, -0.12, 0.12),
		f || 0.01,
		1
	);
	// Neck: nine bits of black card and a box of split pins
	const n = b.neck,
		last = n.length - 1,
		hd = n[last];
	for (let i = 0; i < last; i++)
		strut(n[i].x, n[i].y, n[i + 1].x, n[i + 1].y, 10.4 - i * 0.24, i % 2 ? P.coal2 : P.coal);
	for (let i = 0; i < last; i++) pin(n[i].x, n[i].y, i ? 1.7 : 2.4);
	const a = b.look,
		hf = Math.cos(a) >= 0 ? 1 : -1,
		e = b.eye ?? { x: 0.8, y: 1 };
	at(
		hd.x,
		hd.y,
		() => {
			const open = b.held ? 0.12 : b.honk > 0 ? 0.42 : 0.05;
			for (const [r, c] of [
				[open, '#8a7568'],
				[-open * 0.6, '#6d5c52']
			] as const)
				at(
					4,
					1,
					() =>
						poly(
							[
								[-1, -4.5],
								[9, -5],
								[18, -1.5],
								[25, 4.5],
								[29, 11],
								[21, 7],
								[11, 3.5],
								[-1, 4.5]
							],
							c
						),
					r
				);
			blob(0, 0, 10, 8.6, P.coal);
			blob(2.5, -3, 6.2, 6.2, '#fffdf6');
			pen.pass = 0;
			const q = Math.min(1, 2.7 / (Math.hypot(e.x, e.y) || 1)),
				ca = Math.cos(-a),
				sa = Math.sin(-a),
				ex = e.x * q,
				ey = e.y * q,
				lx = ex * ca - ey * sa,
				ly = (ex * sa + ey * ca) * hf;
			blob(2.5 + lx, -3 + ly, 3.2, 3.2, '#1d1316');
			blob(1.5 + lx, -4 + ly, 0.9, 0.9, '#fff');
			g.beginPath();
			g.arc(2.5, -3, 6, 0, TAU);
			line('rgb(40 20 12 / .35)', 0.8);
			pen.pass = 2;
		},
		a,
		1,
		hf
	);
}
export const beakTip = (b: Bird) => {
	const h = b.neck[b.neck.length - 1],
		hf = Math.cos(b.look) >= 0 ? 1 : -1,
		c = Math.cos(b.look),
		s = Math.sin(b.look);
	return { x: h.x + c * 29 - s * 9 * hf, y: h.y + s * 29 + c * 9 * hf };
};
export function drawTower(b: Bird) {
	let h = 0;
	const baseX = b.x - 6 * b.face,
		baseY = b.y - 49 - Math.abs(Math.sin(b.walk)) * Math.min(4, Math.hypot(b.vx, b.vy) / 30);
	for (const it of b.tower) {
		const F = foodOf(it.kind),
			m = h + F.height / 2,
			k = m / 60,
			off = b.lean * 27 * k ** 1.35,
			bob = it.drop > 0 ? -it.drop * 40 : 0;
		food(it.kind, baseX + off, baseY - h + bob + Math.abs(off) * 0.16, b.lean * 0.42 * k);
		it.px = baseX + off;
		it.py = baseY - h;
		h += F.height - 1;
	}
}
export const towerH = (b: Bird) => b.tower.reduce((s, it) => s + foodOf(it.kind).height - 1, 0);
export const mass = (b: Bird) => b.tower.reduce((s, it) => s + foodOf(it.kind).weight, 0);

/* ---------- Everyone else ---------- */
/** Nanna: a paper doll, tabs and all */
export function drawNanna(n: Nanna, t: number) {
	shade(n.x, n.y, 19, 7, 66);
	inked(11, () => nanna(n, t));
	if (n.say > 0) bubble(n.x, n.y - 104, n.words);
}
function nanna(n: Nanna, t: number) {
	const cross = n.state === 'chase',
		w = n.state === 'sit' ? 0 : Math.sin(n.walk),
		skin = '#efb48f',
		wear = outfit(ART[game.where].pack),
		[print, ...inks] = wear.print;
	at(
		n.x,
		n.y,
		() => {
			for (const k of [-1, 1])
				at(
					k * 5,
					-16,
					() => {
						box(-2.6, 0, 5.2, 14, 1, skin);
						box(-4, 11, 13, 5, 2, wear.shoe ?? '#7f5a92');
					},
					-k * w * 0.35
				);
			at(
				0,
				-10,
				() => {
					at(
						-10,
						-35,
						() => {
							box(-3, -2, 6.4, 19, 3, skin);
							pin(0, 0, 1.6);
						},
						cross ? 0.9 + Math.sin(t * 16) * 0.3 : 0.35
					);
					for (const [x, y, r] of [
						[-9, -43, -0.3],
						[8, -44, 0.3],
						[-17, -20, -1.2],
						[16, -18, 1.2]
					])
						at(x, y, () => box(-3, -5, 6, 6, 0, '#fffaf0'), r); // the fold-over tabs
					poly(
						[
							[-9, -44],
							[8, -45],
							[14, -33],
							[17, -16],
							[20, 1],
							[-19, 1],
							[-15, -20]
						],
						wear.dress
					);
					pen.pass = 0;
					(PRINTS[print] as (...inks: (string | undefined)[]) => void)(...inks);
					pen.pass = 2;
					box(-19, -2, 39, 4.4, 0, '#fffaf0');
					wear.extra?.();
					at(
						9,
						-38,
						() => {
							at(0.5, 17, () => {
								g.beginPath();
								g.arc(0, 6, 6.5, Math.PI, 0);
								line('#8f5230', 2.2);
								box(-11, 5, 22, 15, 1.5, '#c9763d');
								poly(
									[
										[-11, 5],
										[11, 5],
										[0, 13]
									],
									'#e09a5c'
								);
								pin(0, 12.5, 1.7);
							});
							box(-3, -2, 6.6, 21, 3, skin);
							pin(0, 0, 1.6);
						},
						n.swing > 0 ? -2.7 + n.swing * 5 : cross ? -2 + Math.sin(t * 16) * 0.35 : -0.15
					);
					at(
						3,
						-56,
						() => {
							for (const [x, y, r] of [
								[-11, 2, 7],
								[-10, -8, 7.6],
								[-1, -13, 8.4],
								[8, -9, 6.4]
							])
								blob(x, y, r, r, '#cdb3e2');
							poly(
								[
									[-8, -8],
									[8, -8],
									[10, 0],
									[9.5, 6],
									[6, 11.5],
									[-2, 12],
									[-8, 6]
								],
								skin
							);
							wear.hat(t);
							for (const x of [-0.5, 8.6]) {
								blob(x, 0.8, 5, 5, '#fffdf6');
								pen.pass = 0;
								blob(x + 1.3, 1.5, 1.9, 1.9, '#1d1316');
								pen.pass = 2;
							}
							wear.over?.();
							poly(
								[
									[4, 3],
									[8, 7],
									[2.5, 7]
								],
								'#ff86b4'
							);
							if (cross) blob(4.5, 9.6, 2.9, 2.3, '#8a2430');
							else box(1.5, 8.6, 6, 1.7, 0.8, '#c03a55');
						},
						cross ? 0.14 : -0.03
					);
				},
				cross ? 0.2 + w * 0.06 : w * 0.06
			);
		},
		0,
		n.face,
		1
	);
}
export function bubble(x: number, y: number, words: string) {
	g.font = '700 18px "Bricolage Display",sans-serif';
	const w = g.measureText(words).width + 24;
	x = clamp(x, w / 2 + 8, W - w / 2 - 8);
	pen.lift = 1.6;
	inked(5, () => {
		poly(
			[
				[x - w / 2, y - 20],
				[x - w / 2 + 5, y - 24],
				[x + w / 2 - 3, y - 23],
				[x + w / 2, y + 4],
				[x + 8, y + 7],
				[x - 1, y + 18],
				[x - 4, y + 7],
				[x - w / 2 + 2, y + 6]
			],
			'#fff8e8'
		);
	});
	pen.lift = 1;
	g.fillStyle = '#33211a';
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.fillText(words, x, y - 7.5);
}
/** The magpie's origami: flat folds in three blacks and a white */
export function drawMagpie(m: Magpie, t: number) {
	if (m.t < m.warn) {
		const k = m.t / m.warn;
		blob(m.x, m.y, 22 * k, 8 * k, P.cast);
		inked(19, () => {
			const r = 42 - 18 * k;
			for (let i = 0; i < 12; i++) {
				const a = (i / 12) * TAU + t;
				at(
					m.x + Math.cos(a) * r,
					m.y + Math.sin(a) * r * 0.42,
					() => box(-4.5, -1.9, 9, 3.8, 0.6, '#e8472a'),
					Math.atan2(Math.cos(a) * 0.42, -Math.sin(a))
				);
			}
		});
		return;
	}
	const p = magpieAt(m);
	blob(p.x, m.y, 18, 6, P.cast);
	pen.lift = 1.8;
	inked(17, () =>
		at(
			p.x,
			m.y - p.z,
			() => {
				const f = Math.sin(t * 34) * 0.5,
					K = [P.coal, '#2b2527', P.coal2];
				at(
					-2,
					-2,
					() => {
						poly(
							[
								[-9, 1],
								[9, 1],
								[4, -30]
							],
							K[1]
						);
						poly(
							[
								[-9, 1],
								[4, -30],
								[-14, -26]
							],
							K[2]
						);
					},
					-0.4 + f
				);
				poly(
					[
						[-10, -4],
						[-40, -7],
						[-36, 4],
						[-10, 6]
					],
					K[1]
				);
				poly(
					[
						[-12, 0],
						[-38, -1],
						[-36, 4],
						[-10, 6]
					],
					'#fff8e8'
				);
				poly(
					[
						[-16, -2],
						[0, -12],
						[18, -8],
						[6, 10]
					],
					K[0]
				);
				poly(
					[
						[-16, -2],
						[6, 10],
						[-4, 9]
					],
					K[2]
				);
				poly(
					[
						[-10, -4],
						[2, -10],
						[4, -2]
					],
					'#fff8e8'
				);
				at(
					0,
					-1,
					() => {
						poly(
							[
								[-9, 1],
								[10, 1],
								[2, -36]
							],
							K[0]
						);
						poly(
							[
								[-9, 1],
								[2, -36],
								[-15, -29]
							],
							K[2]
						);
						poly(
							[
								[-6, -7],
								[4, -9],
								[0, -22]
							],
							'#fff8e8'
						);
						pin(0, -1, 1.6);
					},
					0.35 + f
				);
				poly(
					[
						[12, -8],
						[20, -13],
						[26, -5],
						[20, 2],
						[10, 2]
					],
					K[0]
				);
				poly(
					[
						[25, -7],
						[42, 0],
						[24, 1]
					],
					'#dcdcd0'
				);
				blob(19, -6, 3.6, 3.6, '#ff7a3c');
				pen.pass = 0;
				blob(20, -5.6, 1.5, 1.5, '#1d1316');
				pen.pass = 2;
			},
			(m.dir > 0 ? 1 : -1) * mix(0.8, -0.7, (m.t - m.warn) / m.dive),
			m.dir,
			1
		)
	);
	pen.lift = 1;
}
const magpieAt = (m: Magpie) => {
	const k = (m.t - m.warn) / m.dive,
		u = k * 2 - 1;
	return { x: m.x + u * m.dir * 250, z: 14 + u * u * 230 };
};
/** The toddler: rashie, nappy, no fear */
export function drawToddler(o: Toddler, t: number) {
	shade(o.x, o.y, 13, 5, 36);
	inked(23, () =>
		at(
			o.x,
			o.y,
			() => {
				const w = Math.sin(o.walk),
					skin = '#efb48f',
					up = Math.sin(t * 14) * 0.3;
				for (const k of [-1, 1])
					at(k * 4.5, -11, () => box(-2.8, -1, 5.6, 12, 2.4, skin), -k * w * 0.4);
				box(-9, -18, 18, 10, 3, '#fff8e8');
				box(-9, -30, 18, 15, 2, '#3f9f9b');
				box(-9, -25, 18, 3.4, 0, '#ffd98a');
				box(-9, -20.5, 18, 2.4, 0, '#ffd98a');
				for (const k of [-1, 1])
					at(
						k * 8,
						-27,
						() => {
							blob(0, -13, 3.8, 3.8, skin);
							box(-2.8, -10, 5.6, 12, 1.5, '#3f9f9b');
							pin(0, 0, 1.4);
						},
						k * (0.9 + up)
					);
				blob(0, -39, 11, 10.4, skin);
				poly(
					[
						[-18, -42],
						[-9, -45],
						[9, -45],
						[18, -42],
						[12, -40],
						[-12, -40]
					],
					'#f0a53a'
				);
				poly(
					[
						[-10, -44],
						[-8, -52],
						[0, -55],
						[8, -52],
						[10, -44]
					],
					'#ffc05c'
				);
				box(-10, -46, 20, 3, 0, '#d9673f');
				for (const x of [-4.4, 4.8]) {
					blob(x, -37.5, 3.4, 3.4, '#fffdf6');
					pen.pass = 0;
					blob(x + Math.sin(t * 9) * 0.9, -36.8, 1.7, 1.7, '#1d1316');
					pen.pass = 2;
				}
				poly(
					[
						[-4, -33],
						[4.5, -33],
						[2, -28.5],
						[-2, -28.5]
					],
					'#a8323a'
				);
				blob(-8, -34, 2, 1.5, '#ff9a9a');
				blob(8.5, -34, 2, 1.5, '#ff9a9a');
			},
			0,
			o.face,
			1
		)
	);
	if (o.say > 0) bubble(o.x, o.y - 72, 'BIRDY!');
}
/** Water's what comes out of the hole punch */
export function drawSprinkler(s: Sprinkler) {
	shade(s.x, s.y, 7, 3, 16);
	inked(29, () => {
		box(s.x - 3.5, s.y - 13, 7, 14, 1, '#7a8782');
		at(
			s.x,
			s.y - 14,
			() => {
				box(-3, -3, 19, 6, 1, '#e56a57');
				pin(0, 0, 1.6);
			},
			s.a,
			1,
			0.7
		);
		for (let i = 1; i < 15; i++) {
			const k = i / 15,
				a = s.a - k * 0.16 * Math.sign(s.w),
				z = Math.sin(k * Math.PI) * 30 + 12 * (1 - k),
				r = 2 + k * 2.2;
			blob(
				s.x + Math.cos(a) * k * 122,
				s.y + Math.sin(a) * k * 82 - z,
				r,
				r,
				['#fff8e8', '#8fd0d6', '#5fb3c0'][i % 3]
			);
		}
	});
}
export function drawBin(jolt: number) {
	const j = jolt > 0 ? Math.sin(jolt * 50) * 0.07 : 0;
	shade(BIN.x, BIN.y + 6, 24, 9, 54);
	pen.soft = 0;
	inked(31, () =>
		at(
			BIN.x,
			BIN.y + 6,
			() => {
				BINS[ART[game.where].bin]();
			},
			j
		)
	);
	food('chips', BIN.x + 6, BIN.y - 43, 0.3 + j, 0.7);
}
