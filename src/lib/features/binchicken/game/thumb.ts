/** One thumb, or the arrow keys. Put a thumb down anywhere and drag: where it lands is the middle. */
import { tipping } from './go.js';
import { at, blob, box, fill, g, inked, pen, pin, poly } from './scissors.js';
import { calm, clamp, game, TAU } from './state.js';
import type { Bird, Point, Spot } from './types.js';

/** How far the thumb goes for full speed, in screen pixels, and how far before anything happens. */
const REACH = 38;
const DEAD = 3;

const ARROWS: Record<string, Point> = {
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
	ArrowUp: [0, -1],
	ArrowDown: [0, 1],
	a: [-1, 0],
	d: [1, 0],
	w: [0, -1],
	s: [0, 1]
};
const POINTER: Point[] = [
	[-5, -8],
	[7, 0],
	[-5, 8]
];
const CHEVRON: Point[] = [
	[-4, -7],
	[1, -7],
	[7, 0],
	[1, 7],
	[-4, 7],
	[1, 0]
];

/** The thumb that's steering, and the middle it's pulling away from. */
let drag: (Spot & { id: number; ax: number; ay: number }) | null = null;
let stick: Spot = { x: 0, y: 0 };
/** Where the last thumb was let go; null until the first one. */
let rest: Spot | null = null;
let shown = 0;
const keys = new Set<string>();
const fingers = new Map<number, Spot>();

/**
 * How far the thumb's pushed, as a speed: no jump leaving the middle, gentle to begin with so a
 * tall pile can be nursed along, and flat out a little before the rim.
 */
function push(d: number) {
	const k = clamp((d - DEAD) / (REACH * 0.88 - DEAD), 0, 1);
	return k * (0.62 + 0.38 * k);
}

function grab(id: number, p: Spot) {
	drag = { id, ax: p.x, ay: p.y, x: p.x, y: p.y };
	stick = { x: 0, y: 0 };
}
function release() {
	if (drag) rest = { x: drag.ax, y: drag.ay };
	drag = null;
	stick = { x: 0, y: 0 };
}
/** Hands off, whatever was held: a go starting or finishing. */
export function letGo() {
	release();
	fingers.clear();
	keys.clear();
}

/** Listens to the canvas and the keyboard until the returned function is called. */
export function watchThumb(canvas: HTMLCanvasElement): () => void {
	const listening = new AbortController();
	const on = { signal: listening.signal };
	const local = (event: PointerEvent): Spot => {
		const r = canvas.getBoundingClientRect();
		return { x: event.clientX - r.left, y: event.clientY - r.top };
	};
	letGo();
	rest = null;

	const down = (event: PointerEvent) => {
		if (game.mode !== 'play') return;
		const p = local(event);
		fingers.set(event.pointerId, p);
		try {
			canvas.setPointerCapture(event.pointerId);
		} catch {
			// Already lifted.
		}
		if (!drag) grab(event.pointerId, p);
	};
	const move = (event: PointerEvent) => {
		if (!fingers.has(event.pointerId)) return;
		const p = local(event);
		fingers.set(event.pointerId, p);
		if (!drag || event.pointerId !== drag.id) return;
		const dx = p.x - drag.ax;
		const dy = p.y - drag.ay;
		const d = Math.hypot(dx, dy) || 1;
		// Past the rim, the middle comes along, so turning back is never far.
		if (d > REACH) {
			drag.ax += dx * (1 - REACH / d);
			drag.ay += dy * (1 - REACH / d);
		}
		drag.x = p.x;
		drag.y = p.y;
		const k = push(d);
		stick = { x: (dx / d) * k, y: (dy / d) * k };
	};
	// Swapping thumbs carries straight on with the one still down; a stray palm never takes over.
	const up = (event: PointerEvent) => {
		fingers.delete(event.pointerId);
		if (drag?.id !== event.pointerId) return;
		const [next] = fingers;
		if (next) grab(...next);
		else release();
	};
	const press = (event: KeyboardEvent) => {
		if (!ARROWS[event.key] || game.mode !== 'play') return;
		keys.add(event.key);
		event.preventDefault();
	};
	canvas.addEventListener('pointerdown', down, on);
	canvas.addEventListener('pointermove', move, on);
	canvas.addEventListener('pointerup', up, on);
	canvas.addEventListener('pointercancel', up, on);
	addEventListener('keydown', press, on);
	addEventListener('keyup', (event) => keys.delete(event.key), on);
	addEventListener('blur', () => keys.clear(), on);
	return () => {
		listening.abort();
		letGo();
	};
}

/** Which way he's being sent, up to 1 each way. On the start screen he just shuffles about. */
export function steer(): Spot {
	if (game.mode !== 'play') return { x: Math.sin(game.go.t * 2.1) > 0 ? 0.32 : -0.06, y: 0 };
	if (!keys.size) return stick;
	let x = 0;
	let y = 0;
	for (const key of keys) {
		x += ARROWS[key][0];
		y += ARROWS[key][1];
	}
	const d = Math.hypot(x, y) || 1;
	return { x: x / d, y: y / d };
}

/** The control: a card disc on the grass, under everyone's feet so it never hides the bin. */
export function drawThumb(t: number) {
	const { scale, ox, oy } = game;
	const world = (x: number, y: number) => [(x - ox) / scale, (y - oy) / scale];
	shown += ((drag ? 1 : 0) - shown) * 0.25;
	const r = REACH / scale;
	const hint = !drag && !rest && !keys.size;
	const [x, y] = drag ? world(drag.ax, drag.ay) : rest ? world(rest.x, rest.y) : [78, 664];
	const sway = hint && !calm ? Math.sin(t * 3.2) * r * 0.62 : 0;
	const [kx, ky] = drag ? world(drag.x, drag.y) : [x + sway, y];

	g.save();
	g.globalAlpha = hint ? 0.95 : 0.34 + shown * 0.5;
	pen.lift = 1.3;
	inked(61, () => {
		// A ring, cut out in one piece: round the outside, then back round the inside.
		const round = (size: number, i: number) => {
			const a = (i / 26) * TAU;
			g.lineTo(x + Math.cos(a) * r * size, y + Math.sin(a) * r * size);
		};
		g.beginPath();
		for (let i = 0; i <= 26; i++) round(1.24, i);
		for (let i = 26; i >= 0; i--) round(0.99, i);
		g.closePath();
		fill('#fff8e8');
		const m = Math.hypot(stick.x, stick.y);
		if (drag && m > 0.04) {
			const a = Math.atan2(stick.y, stick.x);
			const point = () => poly(POINTER, '#ffc46b');
			at(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5, point, a, 0.75 + m * 0.5);
		}
		blob(kx, ky, r * 0.46, r * 0.46, '#e56a57');
		pin(kx, ky, 2.6);
	});
	pen.lift = 1;
	g.restore();
	if (hint) drawHint(x, y - r * 1.24);
}

function drawHint(x: number, top: number) {
	const words = 'Drag anywhere';
	g.font = '700 17px "Bricolage Display",sans-serif';
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	const w = g.measureText(words).width / 2 + 12;
	inked(62, () => box(x - w, top - 34, w * 2, 26, 2, '#fff8e8'));
	g.fillStyle = '#33211a';
	g.fillText(words, x, top - 20.5);
}

/**
 * Which way he's off, in card at his feet, where a thumb can't cover it. It reddens before the
 * pile goes, not after.
 */
export function drawHeading(b: Bird) {
	const go = b.go;
	const m = go ? Math.hypot(go.x, go.y) : 0;
	if (!go || m < 0.05 || b.stun > 0) return;
	const a = Math.atan2(go.y * 0.86, go.x);
	const colour = tipping(b) > 0.62 ? '#e8472a' : '#fff8e8';
	inked(63, () => {
		for (let i = 0; i < 3; i++) {
			if (m <= i * 0.32) return;
			const x = b.x + Math.cos(a) * (40 + i * 13);
			const y = b.y + Math.sin(a) * (30 + i * 12);
			at(x, y, () => poly(CHEVRON, colour), a, 0.8 + i * 0.12);
		}
	});
}
