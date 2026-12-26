/**
 * How a round's tiles arrive in the tray, before you wash them. Each round lands a different way,
 * never the same one twice in a game, with everything about it a little random, so opening a
 * round isn't the same picture every time.
 *
 * Tried and left out: sliding in as rows, which looked as if they'd already been dealt.
 */

import { TRAY } from './tray-size.js';

/** The first tray these were timed in was smaller; they spread to fill the one there is. */
const WIDE = TRAY.halfWidth / 1.81;
const LONG = TRAY.halfLength / 3.345;

export type Landing = 'scatter' | 'pour' | 'stacks' | 'burst';
export const LANDINGS: Landing[] = ['scatter', 'pour', 'stacks', 'burst'];

/** One tile's start: where, how it's turned and tipped, how fast it's going, and when (ms). */
export interface Drop {
	x: number;
	y: number;
	z: number;
	turn: number;
	tip: number;
	vx: number;
	vz: number;
	at: number;
}

function shuffled<T>(list: T[], random: () => number): T[] {
	const out = [...list];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** A game's three landings, all different. */
export const landingsFor = (random = Math.random) => shuffled(LANDINGS, random).slice(0, 3);

export function land(how: Landing, count = 12, random = Math.random): Drop[] {
	const near = () => random() - 0.5;
	const round = () => random() * Math.PI * 2;
	const side = () => (random() < 0.5 ? -1 : 1);
	const each = (make: (i: number) => Drop) => Array.from({ length: count }, (_, i) => make(i));

	// Raining down all over.
	if (how === 'scatter') {
		const cells = shuffled(
			Array.from({ length: count }, (_, i) => i),
			random
		);
		return each((i) => ({
			x: (((cells[i] % 3) - 1) * 0.95 + near() * 0.6) * WIDE,
			z: TRAY.z + ((Math.floor(cells[i] / 3) - 1.5) * 1.35 + near() * 0.9) * LONG,
			y: 1.4 + random() * 1.8,
			turn: round(),
			tip: near() * 0.9,
			vx: near() * 3,
			vz: near() * 3,
			at: i * 85 + random() * 110
		}));
	}
	// Tipped in from one corner, spilling to the far one.
	if (how === 'pour') {
		const sx = side();
		const sz = side();
		return each((i) => ({
			x: sx * (0.85 + near() * 0.5) * WIDE,
			z: TRAY.z + sz * (2.3 + near() * 0.6) * LONG,
			y: 1.8 + random() * 0.8,
			turn: round(),
			tip: near(),
			vx: -sx * (2.5 + random() * 4),
			vz: -sz * (4 + random() * 8),
			at: i * 110
		}));
	}
	// Dropped in the middle, tumbling outwards.
	if (how === 'burst')
		return each((i) => {
			const way = round();
			return {
				x: near() * 1.4,
				z: TRAY.z + near() * 2.4,
				y: 1.6 + random() * 1.2,
				turn: round(),
				tip: near(),
				vx: Math.cos(way) * (5 + random() * 4),
				vz: Math.sin(way) * (9 + random() * 7),
				at: i * 80
			};
		});
	// Three uneven stacks, each leaning its own way until it goes over.
	const heights = shuffled(random() < 0.3 ? [4, 4, 4] : [3, 4, 5], random);
	const across = shuffled([-0.95 * WIDE, 0, 0.95 * WIDE], random);
	const stacks = heights.map((tall, k) => ({
		tall,
		x: across[k] + near() * 0.2,
		z: TRAY.z + ((k - 1) * 2.1 + near() * 0.4) * LONG,
		lean: round(),
		turn: random() * Math.PI
	}));
	return stacks
		.flatMap((stack) =>
			Array.from({ length: stack.tall }, (_, level) => ({
				x: stack.x,
				z: stack.z,
				y: 0.42 + level * 0.76,
				turn: stack.turn + near() * 0.2,
				tip: 0,
				vx: Math.cos(stack.lean) * level * 3 + near(),
				vz: Math.sin(stack.lean) * level * 3 + near(),
				at: 0
			}))
		)
		.slice(0, count);
}
