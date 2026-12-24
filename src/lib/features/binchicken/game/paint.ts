/** Drawing a frame: the backdrop's sheets with what moves between them, then everyone in order. */
import { foodOf } from '../food.js';
import {
	drawBin,
	drawIbis,
	drawMagpie,
	drawNanna,
	drawSprinkler,
	drawToddler,
	drawTower
} from './cast.js';
import { food } from './food-art.js';
import { ART } from './places/index.js';
import { at, box, drawOn, g, inked, pen, poly, shade } from './scissors.js';
import { sheets } from './stage.js';
import { BIN, calm, clamp, game, mix, W } from './state.js';
import { drawHeading, drawThumb } from './thumb.js';
import type { Go, Standing } from './types.js';

export function paint(ctx: CanvasRenderingContext2D) {
	const { ground, mid, fore } = sheets;
	if (!ground) return;
	const s = game.go;
	const place = ART[game.where];
	const d = ctx.canvas.width / game.vw;
	const k = d * game.scale;
	const world = (dx = 0, dy = 0) =>
		ctx.setTransform(k, 0, 0, k, d * (game.ox + dx), d * (game.oy + dy));
	const sheet = (canvas: HTMLCanvasElement | null) => {
		if (!canvas) return;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.drawImage(canvas, 0, 0);
	};
	drawOn(ctx);

	// The backdrop's clock stands still with Reduce Motion on.
	const tide = calm ? 2.2 : game.tide;
	sheet(ground);
	world();
	place.live?.(tide, s);
	sheet(mid);
	world();
	place.near?.(tide);
	sheet(fore);

	world((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
	place.under?.(s, s.t);
	if (game.mode === 'play') {
		drawThumb(s.t);
		drawHeading(s.b);
	}
	drawEveryone(s);
	place.over?.(s, s.t);
	if (game.mode === 'menu') drawHero(s);
	pen.boil = 1 + Math.floor(s.t * 8);
	inked(3, () => {
		for (const p of s.bits)
			at(p.x, p.y, () => box(-p.s * 1.2, -p.s * 0.6, p.s * 2.4, p.s * 1.2, 0, p.c), p.r);
	});
	drawWords(s);
}

/** Whoever's further down the grass is in front. */
function drawEveryone(s: Go) {
	const { t, tod } = s;
	const standing: Standing = s.loose.map((o) => [
		o.y - (o.z ? 0 : 8),
		() => {
			if (o.z > 2) shade(o.x, o.y, 9);
			else shade(o.x, o.y, foodOf(o.kind).width * 0.46 * o.grow, 4);
			food(o.kind, o.x, o.y - o.z, o.r, Math.max(0.01, o.grow * 1.12));
		}
	]);
	const bird = () => {
		drawIbis(s.b, t);
		drawTower(s.b);
	};
	if (game.mode !== 'menu') standing.push([s.b.y, bird]);
	standing.push([s.n.y, () => drawNanna(s.n, t)], [BIN.y, () => drawBin(s.jolt)]);
	for (const p of s.sps) standing.push([p.y, () => drawSprinkler(p)]);
	ART[game.where].list?.(s, t, standing);
	if (tod) standing.push([tod.y, () => drawToddler(tod, t)]);
	standing.sort((a, b) => a[0] - b[0]);
	for (const [, draw] of standing) draw();

	// In an arc, into the bin.
	for (const o of s.bank) {
		const k = clamp(o.t / 0.32, 0, 1);
		const y = mix(o.y, BIN.y - 40, k) - Math.sin(k * Math.PI) * 60;
		food(o.kind, mix(o.x, BIN.x, k), y, k * 6, 1 - k * 0.35);
	}
	for (const m of s.mags) drawMagpie(m, t);
}

/** On the start screen he stands on the card, as big as there's room for. */
function drawHero(s: Go) {
	const y = ((game.cardTop || game.vh * 0.6) - game.oy) / game.scale - 16;
	const k = clamp((y - 150) / 136, 1.2, 2.3);
	const bird = () => {
		g.translate(-s.b.x, -s.b.y);
		drawIbis(s.b, s.t);
		drawTower(s.b);
	};
	at(W / 2 - 8 * k, y, bird, 0, k);
}

/** Words come up on a snipped tag. */
function drawWords(s: Go) {
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.lineJoin = 'round';
	for (const p of s.pops) {
		const big = p.s > 25;
		g.globalAlpha = clamp((1.1 - p.t) * 4, 0, 1);
		g.font = `740 ${p.s}px "Bricolage Display",sans-serif`;
		const w = g.measureText(p.words).width / 2 + p.s * 0.42;
		const h = p.s * 0.72;
		const tag = () => {
			pen.lift = 1.6;
			inked(p.words.length + 40, () =>
				poly(
					[
						[-w, -h + 2],
						[-w + 3, -h],
						[w, -h + 1],
						[w - 2, h],
						[-w + 1, h - 1]
					],
					big ? '#ffc46b' : '#fff8e8'
				)
			);
			pen.lift = 1;
			g.fillStyle = '#33211a';
			g.fillText(p.words, 0, 1);
		};
		const x = clamp(p.x, w + 6, W - w - 6);
		at(x, p.y - p.t * 30, tag, big ? -0.05 : 0.04, Math.min(1, 0.4 + p.t * 6));
		g.globalAlpha = 1;
	}
}
