/**
 * Everything's cut from card: each shape gets a cut edge and a shadow on whatever's under it.
 * These are the shapes the rest of the game is made of, and the paper they're cut from.
 */
import { TAU, calm, seeded } from './state.js';
import type { Draw, Palette, Point } from './types.js';

/* ---------- Card: a tray of coloured paper for the day, and one for dusk ---------- */
export const DAY = {
	night: false,
	sky: ['#efb184', '#f3c48f', '#f7d6a3', '#fbe6be'],
	sun: '#fff6dc',
	cloud: '#fdf3df',
	shore: ['#c98f78', '#b67a68'],
	bridge: '#6f5d62',
	pylon: '#d8ab82',
	sea: ['#a9cdbf', '#84b8b0', '#5f9f9e', '#478889'],
	foam: '#e3efdf',
	wall: ['#d99c6a', '#c4854f'],
	grass: ['#cdc479', '#bfb96b', '#b1ae60', '#a2a256'],
	tuft: ['#99994e', '#d8cf88'],
	cast: 'rgb(86 56 40 / .24)',
	drop: 'rgb(74 38 22 / .34)',
	rim: 'rgb(255 250 236 / .6)',
	ink: '#33211a',
	coal: '#3a3234',
	coal2: '#54494b',
	rugs: [
		['#8fa5a6', '#efe2c4'],
		['#d99480', '#f4e6ca'],
		['#dcb66b', '#f0dcab'],
		['#a78b9d', '#e9d8c6']
	],
	bits: ['#7e9696', '#efe2c4', '#c98a58']
} as Partial<Palette> as Palette;
export const DUSK = {
	night: true,
	sky: ['#2b1c3a', '#57304c', '#97464e', '#dd7c48'],
	sun: '#ffc57c',
	cloud: '#7a4a5e',
	shore: ['#5a344a', '#44293f'],
	bridge: '#2b2032',
	pylon: '#6a4850',
	sea: ['#7a4a5c', '#50466a', '#384265', '#2a3452'],
	foam: '#c9866a',
	wall: ['#7b5a4a', '#5f4439'],
	grass: ['#6d7351', '#616847', '#555c3f', '#495037'],
	tuft: ['#414831', '#7f845c'],
	cast: 'rgb(14 8 16 / .34)',
	drop: 'rgb(10 5 12 / .5)',
	rim: 'rgb(255 226 188 / .34)',
	ink: '#1d1316',
	coal: '#4a4146',
	coal2: '#665a5f',
	rugs: [
		['#5a6a70', '#a1987f'],
		['#8f5a50', '#b09a80'],
		['#96764a', '#ab9567'],
		['#6b566c', '#a08e86']
	],
	bits: ['#64757a', '#b3a88f', '#8a6749']
} as Partial<Palette> as Palette;
/** The colours in use: the place's, over the hour's (setLight in engine.ts). */
export let P: Palette = DAY;
export const setPalette = (to: Palette) => void (P = to);

/** The canvas being drawn on. */
export let g: CanvasRenderingContext2D;
export const drawOn = (to: CanvasRenderingContext2D) => void (g = to);
/** Draws something onto another canvas, then puts everything back as it was. */
export function onCanvas(canvas: HTMLCanvasElement, draw: Draw) {
	const was = g;
	const keep = { ...pen };
	g = canvas.getContext('2d') as CanvasRenderingContext2D;
	draw();
	g = was;
	Object.assign(pen, keep);
}

/* ---------- Scissors: every shape is its own bit of card, with a cut edge and a shadow on whatever's under it ---------- */
/** pass 2 is card, 0 is flat colour. lift and soft shape the shadow; px keeps it in proportion. */
export const pen = { pass: 0, wob: 0, boil: 0, px: 1, lift: 1, soft: 0, slow: false };
export const jig = () => {
	pen.wob = (pen.wob * 16807 + 11) % 2147483647;
	return (pen.wob / 2147483647 - 0.5) * 2;
};
export const faint = (c: string) => c.includes('/');
export const raise = () => {
	if (pen.slow && !pen.soft) return;
	g.shadowColor = P.drop;
	g.shadowOffsetX = -1.1 * pen.px * pen.lift;
	g.shadowOffsetY = 1.5 * pen.px * pen.lift;
	g.shadowBlur = pen.soft * pen.px;
};
export const lower = () => {
	g.shadowColor = 'transparent';
};
export const fill = (c: string) => {
	if (!pen.pass || faint(c)) {
		g.fillStyle = c;
		g.fill();
		return;
	}
	raise();
	g.fillStyle = c;
	g.fill();
	lower();
	g.strokeStyle = P.rim;
	g.lineWidth = 0.7;
	g.lineJoin = 'round';
	g.stroke();
};
export const line = (c: string, w: number) => {
	if (pen.pass && w >= 1.9 && !faint(c)) {
		raise();
		g.strokeStyle = c;
		g.lineWidth = w;
		g.stroke();
		lower();
	} else {
		g.strokeStyle = c;
		g.lineWidth = w;
		g.stroke();
	}
};
/** Cuts round a run of points: closed, and a hair off true. */
function snip(points: readonly (readonly [number, number])[], slip: number) {
	g.beginPath();
	for (const [x, y] of points) g.lineTo(x + jig() * slip, y + jig() * slip);
	g.closePath();
}

/** Round things are cut in short straight snips, the way they come out with real scissors. */
export function blob(x: number, y: number, a: number, b: number, c: string, r = 0) {
	if (!pen.pass || a < 3.2) {
		g.beginPath();
		g.ellipse(x, y, a, b, r, 0, TAU);
	} else {
		const n = a > 14 ? 18 : 13;
		const slip = Math.min(0.7, a * 0.035);
		const [co, si] = [Math.cos(r), Math.sin(r)];
		const points = Array.from({ length: n }, (_, i): Point => {
			const t = ((i + jig() * 0.2) / n) * TAU;
			const u = Math.cos(t) * (a + jig() * slip);
			const v = Math.sin(t) * (b + jig() * slip);
			return [x + u * co - v * si, y + u * si + v * co];
		});
		snip(points, 0);
	}
	fill(c);
}

/** A rectangle with its corners snipped off, `r` deep. */
export function box(x: number, y: number, w: number, h: number, r: number, c: string) {
	if (!pen.pass) {
		g.beginPath();
		g.roundRect(x, y, w, h, r);
	} else {
		const e = Math.min(r, w / 2, h / 2) * 0.62;
		snip(
			[
				[x + e, y],
				[x + w - e, y],
				[x + w, y + e],
				[x + w, y + h - e],
				[x + w - e, y + h],
				[x + e, y + h],
				[x, y + h - e],
				[x, y + e]
			],
			Math.min(0.8, Math.min(w, h) * 0.06) * 0.6
		);
	}
	fill(c);
}

/** Any other shape, corner by corner. */
export function poly(points: readonly (readonly [number, number])[], c: string) {
	snip(points, pen.pass ? 0.3 : 0);
	fill(c);
}

/** Draws something moved, turned and sized. */
export const at = (x: number, y: number, f: Draw, r = 0, sx = 1, sy = sx) => {
	g.save();
	g.translate(x, y);
	if (r) g.rotate(r);
	g.scale(sx, sy);
	f();
	g.restore();
};
export const shade = (x: number, y: number, a: number, b = a * 0.3, len = a * 1.7) => {
	const was = pen.pass;
	pen.pass = 0;
	blob(x - len * 0.42, y + len * 0.15, a * 0.5 + len * 0.52, b, P.cast, -0.34);
	pen.pass = was;
};
/** A brass split pin. */
export const pin = (x: number, y: number, r = 1.9) => {
	const was = pen.pass;
	pen.pass = 2;
	blob(x, y, r, r, '#d9a441');
	pen.pass = 0;
	blob(x + r * 0.3, y - r * 0.35, r * 0.42, r * 0.42, '#ffedb8');
	pen.pass = was;
};
/** Someone made of card: nudged a hair a few times a second, like stop motion. */
export function inked(key: number, f: Draw) {
	const m = g.getTransform();
	pen.px = Math.hypot(m.c, m.d);
	const was = pen.pass;
	pen.pass = 2;
	pen.wob = key * 7919 + 1;
	g.save();
	g.lineCap = g.lineJoin = 'round';
	if (pen.boil && !calm)
		g.translate(Math.sin(pen.boil * 12.9 + key) * 0.28, Math.sin(pen.boil * 78.2 + key) * 0.28);
	f();
	g.restore();
	pen.pass = was;
}

/** Paper fibre, laid over the scenery and every cut-out that's kept as a picture. */
export const fibre = (() => {
	const c = document.createElement('canvas');
	c.width = c.height = 256;
	const x = c.getContext('2d') as CanvasRenderingContext2D,
		rnd = seeded(41),
		im = x.createImageData(256, 256);
	for (let i = 0; i < im.data.length; i += 4) {
		const v = rnd();
		im.data[i] = im.data[i + 1] = im.data[i + 2] = v > 0.5 ? 255 : 40;
		im.data[i + 3] = Math.abs(v - 0.5) * 34;
	}
	x.putImageData(im, 0, 0);
	for (let i = 0; i < 520; i++) {
		const a = rnd() * TAU,
			u = rnd() * 256,
			v = rnd() * 256,
			l = 3 + rnd() * 9;
		x.beginPath();
		x.moveTo(u, v);
		x.quadraticCurveTo(
			u + Math.cos(a) * l * 0.5 + rnd() * 3,
			v + Math.sin(a) * l * 0.5,
			u + Math.cos(a) * l,
			v + Math.sin(a) * l
		);
		x.strokeStyle = rnd() > 0.5 ? 'rgb(255 255 255 / .13)' : 'rgb(70 40 20 / .1)';
		x.lineWidth = 0.7;
		x.stroke();
	}
	return c;
})();
export function texture(c: HTMLCanvasElement, k: number, much = 1) {
	const x = c.getContext('2d') as CanvasRenderingContext2D;
	x.save();
	x.setTransform(k, 0, 0, k, 0, 0);
	x.globalCompositeOperation = 'source-atop';
	x.globalAlpha = much;
	x.fillStyle = x.createPattern(fibre, 'repeat') as CanvasPattern;
	x.fillRect(0, 0, c.width / k, c.height / k);
	x.restore();
}
