/** Nanna's suitcase: a dress, a print and a hat for wherever they've gone. */

import { at, blob, box, g, line, poly } from './scissors.js';
import { TAU, mix } from './state.js';
import type { Draw, Point } from './types.js';

/** Where the sides of the dress are, that far up. */
const hem = (y: number) => {
	const L: Point[] = [
			[-45, -9],
			[-20, -15],
			[1, -19]
		],
		R: Point[] = [
			[-45, 8],
			[-33, 14],
			[-16, 17],
			[1, 20]
		],
		f = (q: Point[]) => {
			for (let i = 1; i < q.length; i++)
				if (y <= q[i][0])
					return mix(q[i - 1][1], q[i][1], (y - q[i - 1][0]) / (q[i][0] - q[i - 1][0]));
			return q[q.length - 1][1];
		};
	return [f(L), f(R)] as const;
};
const SPOTS: Point[] = [
	[-5, -36],
	[6, -38],
	[1, -27],
	[-9, -20],
	[10, -24],
	[3, -12],
	[-13, -7],
	[-3, -4],
	[12, -7]
];
export const PRINTS = {
	flower(a: string, b: string) {
		for (const [x, y] of SPOTS) {
			for (let k = 0; k < 5; k++)
				blob(x + Math.cos(k * 1.257) * 2.2, y + Math.sin(k * 1.257) * 2.2, 1.6, 1.6, a);
			blob(x, y, 1.2, 1.2, b);
		}
	},
	stripe(a: string) {
		for (let y = -40; y < -3; y += 7.4) {
			const [l, r] = hem(y),
				[m, s] = hem(y + 3.4);
			poly(
				[
					[l + 0.6, y],
					[r - 0.6, y],
					[s - 0.6, y + 3.4],
					[m + 0.6, y + 3.4]
				],
				a
			);
		}
	},
	dot(a: string) {
		for (const [x, y] of SPOTS) blob(x, y, 2.3, 2.3, a);
	},
	leaf(a: string, b: string) {
		SPOTS.forEach(([x, y], i) =>
			at(
				x,
				y,
				() => {
					poly(
						[
							[-3.6, 0],
							[0, -1.8],
							[3.6, 0],
							[0, 1.8]
						],
						i % 2 ? a : b
					);
				},
				i * 1.1
			)
		);
	},
	star(a: string) {
		SPOTS.forEach(([x, y], i) =>
			poly(
				[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((j) => {
					const q = (j / 10) * TAU + i,
						r = j % 2 ? 1.2 : 3.2;
					return [x + Math.cos(q) * r, y + Math.sin(q) * r];
				}),
				a
			)
		);
	},
	puff(a: string) {
		for (let y = -38; y < 0; y += 8) {
			const [l, r] = hem(y);
			box(l + 0.6, y, r - l - 1.2, 1.4, 0.4, a);
		}
	},
	zip(a: string) {
		box(-0.6, -44, 2, 43, 0.3, a);
		for (const s of [0, 1])
			for (const y of [-30, -14]) {
				const e = hem(y)[s];
				box(s ? e - 5 : e + 1, y, 4, 12, 0, a);
			}
	}
};
interface Outfit {
	hat: (t: number) => void;
	/** Over her eyes, and over the dress. */
	over?: Draw;
	extra?: Draw;
	dress: string;
	print: [keyof typeof PRINTS, string, string?];
	shoe?: string;
}
export const SUITCASE = {
	visor: {
		hat() {
			poly(
				[
					[-10, -9],
					[8, -9.5],
					[21, -3.5],
					[9, -4],
					[-10, -3]
				],
				'#4fa583'
			);
		},
		dress: '#e56a57',
		print: ['flower', '#ffe2a6', '#c9432f']
	},
	bonnet: {
		hat() {
			poly(
				[
					[-21, -7],
					[19, -10],
					[24, -6],
					[8, -4.5],
					[-17, -3]
				],
				'#d9a94f'
			);
			poly(
				[
					[-11, -7],
					[-9, -18],
					[7, -19],
					[11, -8]
				],
				'#efc56d'
			);
			for (const [x, y, c] of [
				[-9, -10, '#f592b3'],
				[-3, -12, '#fffdf6'],
				[4, -12, '#8f6bb0'],
				[10, -10, '#f592b3']
			] as const) {
				blob(x, y, 3.6, 3.4, c);
				blob(x, y, 1.3, 1.2, '#ffc93c');
			}
		},
		dress: '#4f8f6a',
		print: ['leaf', '#a9cf7a', '#d6e8a0'],
		extra() {
			at(-15, -26, () => {
				box(-5, -8, 10, 8, 1, '#8fb3b5');
				poly(
					[
						[4, -7],
						[13, -11],
						[14, -9],
						[5, -3]
					],
					'#8fb3b5'
				);
			});
		}
	},
	shades: {
		hat() {
			poly(
				[
					[-23, -8],
					[20, -12],
					[27, -7],
					[8, -4.5],
					[-19, -3]
				],
				'#e9c98a'
			);
			poly(
				[
					[-11, -8],
					[-9, -17],
					[7, -18],
					[11, -9]
				],
				'#f6dfa8'
			);
			box(-10.5, -11, 21, 3.6, 0, '#2f93aa');
		},
		over() {
			for (const x of [-0.5, 8.6]) blob(x, 1, 5.6, 4.6, '#2b2527');
			box(3, -1, 4, 1.6, 0.3, '#2b2527');
			box(-9, -1, 5, 1.6, 0.3, '#2b2527');
			for (const x of [-2, 7]) blob(x, -0.4, 1.6, 1.2, '#7a8a96');
		},
		dress: '#fffdf4',
		print: ['stripe', '#2f93aa'],
		shoe: '#ffc93c'
	},
	bucket: {
		hat() {
			poly(
				[
					[-15, -6],
					[14, -8],
					[18, -3.5],
					[-16, -2]
				],
				'#8a8a5a'
			);
			poly(
				[
					[-10, -6],
					[-8, -16],
					[7, -17],
					[10, -7]
				],
				'#a5a570'
			);
			box(-10, -9, 20, 3, 0, '#6b6b42');
		},
		dress: '#a97c55',
		print: ['dot', '#f3e4c8'],
		extra() {
			for (const x of [-3, 4]) {
				box(x - 2.4, -36, 5, 8, 1, '#33302f');
				blob(x, -28, 3, 2.2, '#a9d4e2');
			}
			box(-1, -34, 4, 2, 0, '#33302f');
			g.beginPath();
			g.moveTo(-4, -36);
			g.lineTo(-3, -45);
			g.moveTo(5, -36);
			g.lineTo(5, -45);
			line('#33302f', 1);
		}
	},
	sweat: {
		hat() {
			box(-10.5, -9, 20.5, 4.6, 1.4, '#ffd84a');
			box(-10.5, -7.4, 20.5, 1.4, 0, '#e8472a');
		},
		dress: '#e8609a',
		print: ['zip', '#fffdf6'],
		shoe: '#fffdf6'
	},
	bopper: {
		hat(t: number) {
			box(-9, -11, 18, 3, 1.2, '#8f6bb0');
			for (const [x, r] of [
				[-5, -0.35],
				[6, 0.35]
			])
				at(
					x,
					-11,
					() => {
						g.beginPath();
						g.moveTo(0, 0);
						g.lineTo(0, -11);
						line('#8f6bb0', 1.4);
						poly(
							[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => {
								const a = (i / 10) * TAU - 1.57,
									q = i % 2 ? 2.6 : 5.6;
								return [Math.cos(a) * q, -14 + Math.sin(a) * q];
							}),
							'#ffc93c'
						);
					},
					r + Math.sin(t * 7 + x) * 0.2
				);
		},
		dress: '#5b3f8a',
		print: ['star', '#ffd98a'],
		shoe: '#e8472a'
	},
	sou: {
		hat() {
			poly(
				[
					[-22, 0],
					[-12, -9],
					[9, -10],
					[18, -5],
					[8, -4],
					[-12, -3]
				],
				'#f2b21f'
			);
			poly(
				[
					[-11, -8],
					[-8, -18],
					[5, -19],
					[10, -9]
				],
				'#ffcf3c'
			);
			box(-11, -10, 21, 2.4, 0, '#d9921a');
		},
		dress: '#ffcf3c',
		print: ['zip', '#d9921a'],
		shoe: '#e8472a',
		extra() {
			for (const y of [-38, -28, -18, -8]) blob(2, y, 1.5, 1.5, '#fffdf6');
		}
	},
	beanie: {
		hat() {
			poly(
				[
					[-11, -7],
					[-10, -17],
					[-3, -22],
					[5, -21],
					[10, -15],
					[11, -7]
				],
				'#d9483b'
			);
			box(-12, -9.5, 24, 5, 1.5, '#fff3dc');
			for (let x = -8; x < 9; x += 5) box(x, -15, 2.5, 2.5, 0, '#fff3dc');
			blob(1, -23, 4.6, 4.4, '#fff3dc');
		},
		dress: '#3f6f8f',
		print: ['puff', '#2c5470'],
		shoe: '#8f5a30',
		extra() {
			box(-10, -47, 20, 6, 2, '#ffc46b');
			poly(
				[
					[-8, -43],
					[-3, -43],
					[-4, -28],
					[-10, -29]
				],
				'#ffc46b'
			);
			for (const y of [-40, -34]) box(-9, y, 6, 2, 0, '#e8472a');
		}
	},
	cork: {
		hat(t: number) {
			poly(
				[
					[-20, -7],
					[20, -8],
					[24, -4.5],
					[-16, -4]
				],
				'#8f6543'
			);
			poly(
				[
					[-10, -7],
					[-8, -17],
					[0, -15],
					[8, -18],
					[11, -7]
				],
				'#a97c55'
			);
			for (const [x, i] of [
				[-15, 0],
				[-5, 1],
				[13, 2],
				[21, 3]
			])
				at(
					x,
					-5,
					() => {
						g.beginPath();
						g.moveTo(0, 0);
						g.lineTo(0, 7);
						line('#5a4132', 0.7);
						box(-1.5, 6, 3, 4, 0.6, '#e6c99b');
					},
					Math.sin(t * 5 + i) * 0.3
				);
		},
		dress: '#8fa07a',
		print: ['leaf', '#c9d0a0', '#6d7d58'],
		shoe: '#8f5a30'
	},
	beret: {
		hat() {
			blob(-3, -13, 15, 6, '#c9352f', -0.16);
			blob(-6, -15, 9, 3, '#e0564c', -0.16);
			box(-4, -21, 2, 4, 0.4, '#c9352f');
			box(-10, -10, 20, 3.4, 1, '#9a2622');
		},
		dress: '#fffdf6',
		print: ['stripe', '#2f3b57'],
		shoe: '#c9352f',
		extra() {
			poly(
				[
					[-10, -46],
					[10, -47],
					[11, -42],
					[2, -39],
					[-9, -41]
				],
				'#c9352f'
			);
			poly(
				[
					[-6, -42],
					[0, -41],
					[-4, -30],
					[-10, -32]
				],
				'#c9352f'
			);
		}
	},
	blossom: {
		hat() {
			box(-10, -11, 20, 2.6, 1, '#6da06a');
			for (const [x, y] of [
				[-9, -9],
				[-3, -12],
				[4, -12.5],
				[10, -10]
			]) {
				for (let i = 0; i < 5; i++)
					blob(x + Math.cos(i * 1.257) * 2.2, y + Math.sin(i * 1.257) * 2.2, 1.8, 1.8, '#f8b8cb');
				blob(x, y, 1.2, 1.2, '#e2527a');
			}
		},
		dress: '#4f8fc0',
		print: ['dot', '#fffdf6'],
		shoe: '#fffdf6',
		extra() {
			g.beginPath();
			g.moveTo(-6, -45);
			g.lineTo(-1, -31);
			g.lineTo(6, -45);
			line('#33302f', 1.1);
			box(-6, -32, 11, 8, 1, '#33302f');
			blob(0, -28, 3, 3, '#a9d4e2');
		}
	},
	crown: {
		hat() {
			for (const [x, r] of [
				[-8, -0.7],
				[-3, -0.3],
				[2, 0.05],
				[7, 0.4],
				[11, 0.75]
			])
				at(
					x,
					-9,
					() =>
						poly(
							[
								[-2.4, 0],
								[2.4, 0],
								[0, -15]
							],
							'#6fc2a4'
						),
					r
				);
			poly(
				[
					[-11, -6],
					[11, -8],
					[12, -13],
					[-11, -12]
				],
				'#4fa583'
			);
		},
		dress: '#e8923a',
		print: ['flower', '#fffdf6', '#c9432f'],
		shoe: '#fffdf6'
	}
} satisfies Record<string, Outfit>;
export type OutfitId = keyof typeof SUITCASE;
export const outfit = (id: OutfitId): Outfit => SUITCASE[id];
