/**
 * What the whole game shares while it's open: the go being played, where it is, and how the world
 * fits this screen. One game at a time, so it's one object rather than something passed around.
 */
import type { Picnic } from '../picnic.js';
import type { PlaceId } from '../places.js';
import type { Go, Rug } from './types.js';

export { seeded } from '../picnic.js';

export const W = 390;
export const H = 720;
export const TAU = Math.PI * 2;
export const BIN = { x: 196, y: 640 };
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A piece of scenery cut out once and kept (stage.ts). */
export interface Piece {
	c: HTMLCanvasElement;
	w: number;
	h: number;
	ax: number;
	ay: number;
}

const LAYOUTS: Rug[][] = [
	[
		{ x: 92, y: 236, w: 128, h: 74, r: -0.08 },
		{ x: 288, y: 308, w: 134, h: 84, r: 0.05, nanna: true },
		{ x: 96, y: 440, w: 130, h: 78, r: 0.07 },
		{ x: 300, y: 506, w: 116, h: 70, r: -0.06 }
	],
	[
		{ x: 98, y: 318, w: 126, h: 76, r: 0.06 },
		{ x: 286, y: 254, w: 134, h: 84, r: -0.05, nanna: true },
		{ x: 104, y: 506, w: 128, h: 74, r: -0.07 },
		{ x: 302, y: 432, w: 118, h: 78, r: 0.07 }
	]
];
/** The rugs the way a place lays them. */
export const layRugs = (layout = 0, flip = false): Rug[] =>
	LAYOUTS[layout].map((rug) => (flip ? { ...rug, x: W - rug.x, r: -rug.r } : rug));

export const game = {
	picnic: null as unknown as Picnic,
	go: null as unknown as Go,
	mode: 'menu' as 'menu' | 'play' | 'over',
	where: 'harbour' as PlaceId,
	rugs: layRugs(),
	/** Working a go out without drawing or sounding it. */
	quiet: false,
	/** The backdrop's own clock, which never starts over. */
	tide: 0,
	// How the world fits the screen.
	scale: 1,
	ox: 0,
	oy: 0,
	vw: 0,
	vh: 0,
	/** How far down the start card is, so he can stand on it. */
	cardTop: 0,
	/** Cut once and kept until the light, the place or the screen changes. */
	pieces: {} as Record<string, Piece>,
	fog: null as HTMLCanvasElement | null
};
