import { food } from './food-art.js';
import { stars } from './scenery.js';
import { at, blob, box, fill, g, line, pen, pin, poly } from './scissors.js';
import { TAU } from './state.js';
import type { Crook, Crosser, Gardener } from './types.js';

/* ---------- Passers-by ---------- */
export const SKIN = '#efb48f';
export function wheel(x: number, y: number, r: number) {
	g.beginPath();
	g.arc(x, y, r, 0, TAU);
	line('#3a3234', 2.6);
	g.beginPath();
	for (let i = 0; i < 3; i++) {
		g.moveTo(x - Math.cos(i) * r, y - Math.sin(i) * r);
		g.lineTo(x + Math.cos(i) * r, y + Math.sin(i) * r);
	}
	line('#fff8e8', 0.7);
	pin(x, y, 1.5);
}
export function drawBike(c: Crosser, t: number) {
	const col = ['#e56a57', '#38a3b8', '#ffc46b', '#8f6bb0', '#5aa84f'][c.n];
	wheel(-14, -9, 9);
	wheel(15, -9, 9);
	g.beginPath();
	g.moveTo(-14, -9);
	g.lineTo(-4, -22);
	g.lineTo(10, -22);
	g.lineTo(0, -9);
	g.lineTo(-4, -22);
	g.moveTo(0, -9);
	g.lineTo(-14, -9);
	g.moveTo(15, -9);
	g.lineTo(9, -28);
	line(col, 2.8);
	at(-3, -24, () => box(-2.6, 0, 5, 14, 2, SKIN), -0.5 + Math.sin(t * 16) * 0.4);
	box(-9, -42, 13, 18, 3, '#fff8e8');
	box(-9, -37, 13, 4, 0, col);
	at(1, -38, () => box(0, -2, 12, 4.4, 2, SKIN), 0.6);
	blob(0, -50, 9, 8.6, SKIN);
	g.beginPath();
	g.arc(-0.5, -52, 9.8, Math.PI, 0);
	g.closePath();
	fill(col);
	blob(4, -49, 2.8, 2.8, '#fffdf6');
	pen.pass = 0;
	blob(5, -48.6, 1.4, 1.4, '#1d1316');
	pen.pass = 2;
	blob(5.5, -44.5, 2, 1.6, '#a8323a');
}
export function drawDodgem(c: Crosser, t: number) {
	const col = ['#e8472a', '#2f8fa8', '#ffb02e', '#8f4fa0', '#4f9a4b'][c.n];
	g.beginPath();
	g.moveTo(-15, -20);
	g.lineTo(-15, -76);
	line('#8a8f8c', 2);
	if ((t * 14) % 2 < 1) at(-15, -78, () => stars([[0, 0]]));
	box(-27, -9, 54, 9, 4, '#33302f');
	poly(
		[
			[-25, -9],
			[-24, -26],
			[-12, -28],
			[-8, -18],
			[12, -19],
			[25, -14],
			[26, -9]
		],
		col
	);
	poly(
		[
			[-6, -12],
			[6, -12],
			[10, -16],
			[-3, -16]
		],
		'#fff8e8'
	);
	box(-13, -34, 13, 18, 3, '#ffd98a');
	blob(-5, -41, 8.4, 8, SKIN);
	poly(
		[
			[-14, -44],
			[-12, -51],
			[-3, -52],
			[4, -46],
			[2, -43]
		],
		'#6b3c28'
	);
	blob(-1, -41, 2.6, 2.6, '#fffdf6');
	pen.pass = 0;
	blob(0, -40.7, 1.3, 1.3, '#1d1316');
	pen.pass = 2;
	blob(0, -36.5, 2.6, 2.2, '#a8323a');
	blob(23, -14, 3, 3, '#ffe9a8');
}
export function drawRoo(c: Crosser) {
	const k = Math.sin(c.t * 5.4 * 2) * 0.12,
		a = '#b9774a',
		d = '#94583a',
		l = '#e6c199';
	at(
		-10,
		-18,
		() =>
			poly(
				[
					[2, -5],
					[-14, 2],
					[-30, 14],
					[-34, 20],
					[-24, 15],
					[-8, 9],
					[4, 6]
				],
				d
			),
		k * 2
	);
	at(
		-4,
		-14,
		() => {
			poly(
				[
					[-6, -6],
					[8, -4],
					[5, 6],
					[16, 12],
					[15, 15.5],
					[-1, 13],
					[-7, 4]
				],
				d
			);
		},
		-k * 3
	);
	poly(
		[
			[-15, -14],
			[-14, -30],
			[-4, -40],
			[6, -46],
			[10, -40],
			[8, -26],
			[4, -12],
			[-6, -8]
		],
		a
	);
	poly(
		[
			[2, -14],
			[8, -26],
			[9, -38],
			[3, -32],
			[-1, -18]
		],
		l
	);
	poly(
		[
			[-1, -20],
			[8, -22],
			[6, -13],
			[0, -12]
		],
		d
	);
	blob(4, -24, 4, 3.6, a);
	poly(
		[
			[2, -26],
			[1, -31],
			[4, -27]
		],
		a
	);
	pen.pass = 0;
	blob(5, -24.5, 0.9, 0.9, '#1d1316');
	pen.pass = 2;
	at(7, -36, () => box(-1, 0, 3.4, 11, 1.4, d), -0.5);
	for (const r of [-0.35, 0.05])
		at(
			9,
			-52,
			() =>
				poly(
					[
						[-2.4, 0],
						[2.4, 0],
						[0.6, -14],
						[-1.4, -13]
					],
					a
				),
			r
		);
	poly(
		[
			[4, -44],
			[6, -54],
			[14, -54],
			[24, -47],
			[22, -43],
			[10, -42]
		],
		a
	);
	blob(23, -46, 2, 1.8, '#33211a');
	blob(13, -50, 2.8, 2.8, '#fffdf6');
	pen.pass = 0;
	blob(14, -49.7, 1.4, 1.4, '#1d1316');
	pen.pass = 2;
}
export function drawDog(c: Crook, t: number) {
	const w = Math.sin(c.walk * 2),
		a = '#c98843',
		d = '#8f5a30';
	for (const [x, p] of [
		[-15, w],
		[-10, -w],
		[9, -w],
		[14, w]
	])
		at(x, -9, () => box(-1.8, 0, 3.6, 9, 1.4, d), p * 0.5);
	at(
		-19,
		-16,
		() =>
			poly(
				[
					[0, 2],
					[-13, -7],
					[-11, -10],
					[2, -2]
				],
				d
			),
		Math.sin(t * 22) * 0.35
	);
	box(-20, -20, 40, 12, 6, a);
	box(-6, -21, 7, 12.5, 1, '#e56a57');
	blob(23, -23, 8, 7, a);
	poly(
		[
			[25, -25],
			[38, -20],
			[37, -16],
			[24, -17]
		],
		a
	);
	blob(38, -19.5, 2.2, 2, '#33211a');
	at(
		18,
		-28,
		() =>
			poly(
				[
					[-3, 0],
					[4, 0],
					[2, 14],
					[-4, 13]
				],
				d
			),
		0.2 + Math.abs(w) * 0.3
	);
	blob(26, -26, 2.8, 2.8, '#fffdf6');
	pen.pass = 0;
	blob(27, -25.7, 1.4, 1.4, '#1d1316');
	pen.pass = 2;
	if (c.bag) food(c.bag.kind, 38, -10, -0.2, 0.86);
	else
		poly(
			[
				[31, -16],
				[35, -16],
				[34, -9],
				[31, -10]
			],
			'#ff86a0'
		);
}
export function drawSquirrel(c: Crook) {
	const w = Math.sin(c.walk * 3),
		a = '#8a8580',
		l = '#e9e2d6';
	at(
		-8,
		-5,
		() => {
			poly(
				[
					[2, 3],
					[-8, 0],
					[-15, -10],
					[-14, -22],
					[-7, -29],
					[1, -26],
					[-3, -22],
					[-5, -14],
					[0, -6],
					[6, -3]
				],
				'#a7a19a'
			);
			poly(
				[
					[-4, -2],
					[-10, -10],
					[-9, -20],
					[-5, -23],
					[-8, -13],
					[-2, -5]
				],
				l
			);
		},
		w * 0.12
	);
	box(-8, -4, 8, 4, 1.5, a);
	blob(0, -9, 9, 7, a, -0.3);
	blob(4, -7, 4.6, 4.6, l);
	blob(10, -16, 6.4, 5.8, a);
	for (const x of [6.5, 11])
		poly(
			[
				[x - 2, -20],
				[x + 2, -20.5],
				[x, -26]
			],
			a
		);
	blob(12, -17, 2.4, 2.4, '#fffdf6');
	pen.pass = 0;
	blob(12.7, -16.7, 1.2, 1.2, '#1d1316');
	pen.pass = 2;
	blob(16, -14.5, 1.3, 1.1, '#33211a');
	if (c.bag) food(c.bag.kind, 15, -3, -0.1, 0.8);
	else at(8, -8, () => box(0, -1.2, 7, 2.6, 1, a), 0.2);
}
export function drawPigeon(c: Crook, t: number) {
	const fly = c.state === 'fly',
		p = c.peck ? Math.max(0, Math.sin(t * 15)) : 0,
		w = Math.sin(c.walk * 3);
	if (!fly)
		for (const k of [-1, 1])
			at(k * 2.5, -5, () => box(-0.9, 0, 1.8, 6, 0.4, '#d9785c'), k * w * 0.5);
	poly(
		[
			[-8, -10],
			[-19, -9],
			[-18, -5],
			[-7, -5]
		],
		'#6f7a86'
	);
	blob(0, -9, 10, 7, '#96a1ad');
	if (fly)
		for (const k of [0, 0.5])
			at(
				-1,
				-12,
				() =>
					poly(
						[
							[-5, 2],
							[5, 2],
							[2, -20],
							[-8, -17]
						],
						k ? '#7c8895' : '#b4bdc6'
					),
				Math.sin(t * 38 + k) * 0.8
			);
	else {
		poly(
			[
				[4, -12],
				[-9, -11],
				[-14, -6],
				[-2, -5]
			],
			'#7c8895'
		);
		poly(
			[
				[-6, -11],
				[-3, -11],
				[-6, -5.5],
				[-9, -5.5]
			],
			'#565f69'
		);
	}
	at(
		6,
		-12,
		() => {
			poly(
				[
					[-4, 4],
					[4, 3],
					[5, -6],
					[-1, -7]
				],
				'#4f9a84'
			);
			blob(3, -8, 5, 4.7, '#7c8895');
			poly(
				[
					[7, -9],
					[13, -6.5],
					[7, -5.5]
				],
				'#f0b25a'
			);
			blob(4.4, -8.6, 1.9, 1.9, '#ffb06a');
			pen.pass = 0;
			blob(4.8, -8.4, 0.9, 0.9, '#1d1316');
			pen.pass = 2;
			at(
				1.5,
				-12,
				() => {
					blob(-0.5, 0, 7.5, 2.7, '#c9352f');
					box(-1, -4.5, 1.6, 3, 0.3, '#c9352f');
				},
				-0.18
			);
		},
		p * 1.15
	);
}
export function drawGardener(o: Gardener, t: number) {
	const w = o.busy ? 0 : Math.sin(o.walk);
	for (const k of [-1, 1])
		at(
			k * 4.5,
			-17,
			() => {
				box(-3, 0, 6, 14, 1, '#4b6b52');
				box(-4, 11.5, 11, 5.5, 2, '#5a4132');
			},
			-k * w * 0.4
		);
	box(-11, -45, 22, 31, 4, '#fff8e8');
	box(-10, -34, 20, 21, 2, '#4b6b52');
	box(-8, -44, 3.4, 12, 0.5, '#4b6b52');
	box(5, -44, 3.4, 12, 0.5, '#4b6b52');
	box(-5, -31, 10, 7, 1, '#6d8d72');
	box(-19, -44, 9, 22, 3, '#e8762f');
	at(
		4,
		-37,
		() => {
			box(-3, -2.5, 14, 5.4, 2.5, SKIN);
			poly(
				[
					[2, -3],
					[30, -6],
					[34, -9],
					[34, 9],
					[30, 5],
					[2, 3]
				],
				'#33302f'
			);
			box(12, -5, 7, 9.5, 1.5, '#e8762f');
		},
		0.42 + (o.busy ? Math.sin(t * 40) * 0.03 : 0)
	);
	blob(1, -53, 9.5, 9, SKIN);
	poly(
		[
			[-17, -57],
			[18, -58],
			[12, -55],
			[-11, -54]
		],
		'#d9a94f'
	);
	poly(
		[
			[-9, -57],
			[-7, -67],
			[7, -67],
			[10, -58]
		],
		'#efc56d'
	);
	box(-9, -60, 18.5, 3, 0, '#4b6b52');
	for (const x of [2, 8]) {
		blob(x, -53, 2.8, 2.8, '#fffdf6');
		pen.pass = 0;
		blob(x + 0.9, -52.6, 1.2, 1.2, '#1d1316');
		pen.pass = 2;
	}
	poly(
		[
			[-1, -47],
			[5, -49.5],
			[12, -47],
			[9, -45],
			[5, -46.5],
			[2, -45]
		],
		'#d9d2c5'
	);
}
