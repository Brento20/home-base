/**
 * The shadow box. A place's backdrop is cut in layers: `back`, then `live` (what moves behind
 * things), then `front`, then `near` (what moves in front of that), then `lip`. back, front and
 * lip are painted once onto sheets the size of the screen; live and near are drawn every frame
 * from pieces that were each cut once (`show`).
 */
import { ART } from './places/index.js';
import { PROPS } from './props.js';
import { CUTS, daisies, LAMPS, tufts } from './scenery.js';
import { at, blob, box, fill, g, line, onCanvas, P, pen, texture } from './scissors.js';
import { game, H, seeded, W, type Piece } from './state.js';
import type { Kit, Rug } from './types.js';

export const sheets = {
	ground: null as HTMLCanvasElement | null,
	mid: null as HTMLCanvasElement | null,
	fore: null as HTMLCanvasElement | null
};

/** Pixels to a point: every one the screen has, up to a phone's three, unless it can't keep up. */
export const sharpness = { most: 3 };
export const density = () => Math.min(devicePixelRatio || 1, sharpness.most);

/** Where the ground's cut edge runs. */
const sill = (x: number) => 137 + 2 * Math.sin(x * 0.05) + 0.5 * Math.sin(x * 1.3);

function kit(x0: number, y0: number, w: number, h: number): Kit {
	const x1 = x0 + w;
	return {
		x0,
		x1,
		y0,
		w,
		h,
		rnd: seeded(7),
		strip(y, edge, colour, to) {
			g.beginPath();
			g.moveTo(x0 - 9, to);
			for (let x = x0 - 9; x <= x1 + 9; x += 4) g.lineTo(x, y + edge(x));
			g.lineTo(x1 + 9, to);
			g.closePath();
			fill(colour);
		},
		wave: (along, wide, deep) => (x) => -Math.abs(Math.sin(((x + along) * Math.PI) / wide)) * deep
	};
}

/** Scenery's cut from thicker card than people are: a longer, softer shadow. */
function thickCard() {
	const m = g.getTransform();
	Object.assign(pen, { px: Math.hypot(m.c, m.d), pass: 2, soft: 2.6, lift: 1.7, wob: 5 });
	g.lineCap = g.lineJoin = 'round';
}
const thinCard = () => Object.assign(pen, { pass: 0, soft: 0, lift: 1 });
const grain = () => Math.max(1, pen.px * 0.72);

/** Fits the world to the canvas and paints the place's sheets. */
export function setStage(canvas: HTMLCanvasElement) {
	const r = canvas.getBoundingClientRect();
	if (!r.width || !r.height) return;
	const d = density();
	const scale = Math.min(r.width / W, r.height / H);
	canvas.width = Math.round(r.width * d);
	canvas.height = Math.round(r.height * d);
	// Sizing a canvas forgets this. Cut-outs are turned and shrunk as they're drawn.
	const ctx = canvas.getContext('2d');
	if (ctx) ctx.imageSmoothingQuality = 'high';
	Object.assign(game, {
		vw: r.width,
		vh: r.height,
		scale,
		ox: (r.width - W * scale) / 2,
		oy: (r.height - H * scale) * 0.62,
		pieces: {}
	});
	const ground = document.createElement('canvas');
	ground.width = canvas.width;
	ground.height = canvas.height;
	onCanvas(ground, () => {
		g.setTransform(d * scale, 0, 0, d * scale, d * game.ox, d * game.oy);
		paintGround(-game.ox / scale, -game.oy / scale, r.width / scale, r.height / scale);
	});
	sheets.ground = ground;
	sheets.mid = standingSheet('front', canvas.width);
	sheets.fore = standingSheet('lip', canvas.width);
}

/** One of the sheets that stands in front of what moves, trimmed to the ground's edge. */
function standingSheet(name: 'front' | 'lip', width: number): HTMLCanvasElement | null {
	const place = ART[game.where];
	if (!place[name]) return null;
	const { scale, ox, oy } = game;
	const d = density();
	const low = place.sill ?? 0;
	const x0 = -ox / scale;
	const y0 = -oy / scale;
	const w = game.vw / scale;
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = Math.ceil((oy + (146 + low) * scale) * d);
	onCanvas(canvas, () => {
		g.setTransform(d * scale, 0, 0, d * scale, d * ox, d * oy);
		g.beginPath();
		g.moveTo(x0 - 9, y0 - 9);
		g.lineTo(x0 + w + 9, y0 - 9);
		for (let x = x0 + w + 9; x >= x0 - 9; x -= 3) g.lineTo(x, sill(x) + low);
		g.closePath();
		g.clip();
		thickCard();
		const size = grain();
		place[name]?.(kit(x0, y0, w, game.vh / scale));
		thinCard();
		texture(canvas, size);
	});
	return canvas;
}

/** Something that moves, cut out once and kept. */
function piece(key: string): Piece {
	const id = game.where + key;
	if (game.pieces[id]) return game.pieces[id];
	const [w, h, ax, ay, draw] = ART[game.where].cuts?.[key] ?? CUTS[key];
	const k = Math.max(2, game.scale * density() * 1.1);
	const c = document.createElement('canvas');
	c.width = w * k;
	c.height = h * k;
	onCanvas(c, () => {
		g.scale(k, k);
		g.translate(ax, ay);
		g.lineCap = g.lineJoin = 'round';
		Object.assign(pen, { px: k, pass: 2, soft: 0.8, lift: 0.8, wob: key.length * 997 + 7 });
		draw();
		texture(c, k * 0.7, 0.5);
	});
	return (game.pieces[id] = { c, w, h, ax, ay });
}
export function show(key: string, x: number, y: number, r = 0, sx = 1, sy = sx) {
	const p = piece(key);
	at(x, y, () => g.drawImage(p.c, -p.ax, -p.ay, p.w, p.h), r, sx, sy);
}

/** The place, sky to nearest grass. `brief` is only its view, moving parts and all, for a picture. */
export function paintGround(x0: number, y0: number, w: number, h: number, brief = false) {
	const place = ART[game.where];
	const k = kit(x0, y0, w, h);
	const { strip, rnd } = k;
	const to = y0 + h + 9;
	thickCard();
	const size = grain();
	place.back(k);
	if (brief) {
		thinCard();
		place.live?.(2.2);
		thickCard();
		place.front?.(k);
		thinCard();
		place.near?.(2.2);
		thickCard();
		place.lip?.(k);
	}
	thickCard();
	const low = brief ? (place.sill ?? 0) : 0;
	strip(137, (x) => sill(x) - 137 + low, P.grass[0], to);
	place.shore?.(k);
	if (!brief) {
		// Three more sheets of ground, then what's lying on them.
		const rough = (tall: number, long: number, along: number) => (x: number) =>
			tall * Math.sin(x * long + along) + rnd() * 0.8;
		strip(272, rough(13, 0.016, 1), P.grass[1], to);
		strip(412, rough(-14, 0.014, 0), P.grass[2], to);
		strip(566, rough(11, 0.018, 2), P.grass[3], to);
		Object.assign(pen, { soft: 1, lift: 0.8 });
		if (place.decor) place.decor(k);
		else {
			tufts(k);
			daisies(k);
		}
		Object.assign(pen, { soft: 1.8, lift: 1.2 });
		game.rugs.forEach(drawRug);
		if (P.night && place.lamps) LAMPS[place.lamps](k);
	}
	light(x0, w, h);
	thinCard();
	texture(g.canvas as HTMLCanvasElement, size);
}

/** Low sun (or moon) from the right, falling off towards the near left. */
function light(x0: number, w: number, h: number) {
	if (P.night && !P.moon) {
		const glow = g.createRadialGradient(195, 320, 30, 195, 320, 340);
		glow.addColorStop(0, 'rgb(255 190 110 / .16)');
		glow.addColorStop(1, 'rgb(255 180 100 / 0)');
		g.fillStyle = glow;
		g.fillRect(x0, 134, w, h);
	}
	const fall = g.createLinearGradient(x0 + w, 134, x0 + w * 0.1, 134 + h * 0.85);
	const near = P.moon ? 'rgb(200 214 255 / .12)' : 'rgb(255 170 100 / .1)';
	fall.addColorStop(0, P.night ? near : 'rgb(255 238 186 / .28)');
	fall.addColorStop(0.5, 'rgb(255 220 160 / 0)');
	fall.addColorStop(1, P.night ? 'rgb(12 6 20 / .34)' : 'rgb(110 60 50 / .16)');
	g.fillStyle = fall;
	g.fillRect(x0, 134, w, h);
}

/** A rug woven from strips (Nanna's is checked), or a plain tarp with its eyelets. */
function drawRug(rug: Rug, i: number) {
	const [a, b] = P.rugs[i];
	const { w, h } = rug;
	const weave = () => {
		for (let y = -h / 2 + 3; y < h / 2 - 1; y += 6) box(-w / 2 - 5, y, w + 10, 2.6, 0, b);
		box(-w / 2, -h / 2, w, h, 2, b);
		const keep = pen.lift;
		Object.assign(pen, { soft: 0.6, lift: 0.5 });
		if (ART[game.where].tarp) {
			box(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 1, a);
			for (const x of [-1, 1])
				for (const y of [-1, 1]) blob(x * (w / 2 - 6), y * (h / 2 - 6), 2.2, 2.2, '#fff8e8');
			g.beginPath();
			for (const x of [-w / 6, w / 6]) {
				g.moveTo(x, -h / 2 + 4);
				g.lineTo(x, h / 2 - 4);
			}
			line('rgb(255 255 255 / .28)', 1);
		} else if (rug.nanna) {
			for (let y = -h / 2 + 4; y < h / 2 - 6; y += 17) box(-w / 2 + 1, y, w - 2, 9, 0, a);
			for (let x = -w / 2 + 5; x < w / 2 - 6; x += 18)
				for (let y = -h / 2 + 1, k = 0; y < h / 2 - 4; y += 17, k++)
					if ((k + Math.round((x + w) / 18)) % 2) box(x, y, 9, 15, 0, a);
		} else for (let x = -w / 2 + 5; x < w / 2 - 6; x += 23) box(x, -h / 2, 11, h, 0, a);
		Object.assign(pen, { soft: 1.8, lift: keep });
	};
	at(rug.x, rug.y, weave, rug.r);
	// Something of theirs on each rug but Nanna's.
	const [one, two, three] = ART[game.where].props;
	if (i === 0) at(rug.x - w * 0.33, rug.y - h * 0.2, PROPS[one]);
	if (i === 2) at(rug.x + w * 0.36, rug.y - h * 0.32, PROPS[two]);
	if (i === 3) at(rug.x + w * 0.36, rug.y - h * 0.32 + 6, PROPS[three]);
}
