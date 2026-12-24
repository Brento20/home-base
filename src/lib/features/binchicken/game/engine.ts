/**
 * Bin Chicken, the game itself. The page (routes/(app)/games/bin-chicken) has the words, buttons
 * and scores; this has the canvas, the clock and the sound. It's bundled on its own and loaded
 * only when the game's opened (tools/lazy-game.ts), so the rest of the app never carries it.
 *
 *   scissors.ts   the shapes everything's cut from, and the paper
 *   stage.ts      the backdrop: sheets of card, and the pieces that move between them
 *   places/       each place: how it looks, what goes wrong there, what it sounds like
 *   go.ts         one thirty-second go; trouble.ts and passersby.ts for what places share
 *   cast.ts       the bird, Nanna, the magpie, the toddler, the bin
 *   thumb.ts      the control, paint.ts a frame, sounds.ts every sound
 */
import type { FoodId } from '../food.js';
import type { Picnic } from '../picnic.js';
import type { PlaceId } from '../places.js';
import { autopilot, tryOut } from './autopilot.js';
import { clearPlates, food } from './food-art.js';
import { newGo, play, say, step } from './go.js';
import { paint } from './paint.js';
import { ART } from './places/index.js';
import { P, DAY, drawOn, DUSK, g, onCanvas, pen, setPalette } from './scissors.js';
import { mixed } from './scenery.js';
import { chatter, closeSound, hush, listen, setSoundOn, wake } from './sounds.js';
import { density, paintGround, setStage, sharpness } from './stage.js';
import { game, layRugs } from './state.js';
import { letGo, steer, watchThumb } from './thumb.js';
import type { Palette, Trip } from './types.js';

export interface PicnicEvents {
	/** Whole seconds left and dollars in the bin, whenever either changes. */
	score: (left: number, dollars: number) => void;
	/** Time's up. `left` is how many things were still on his back. */
	finished: (go: { dollars: number; best: Trip | null; left: number }) => void;
}

const isDark = () => document.documentElement.dataset.mode !== 'light';

/** The hour's colours with the place's over them; its rugs fade with the light if it doesn't say. */
function setLight(where: PlaceId, dark: boolean) {
	const place = ART[where];
	const night = dark || Boolean(place.night);
	const palette: Palette = {
		...(night ? DUSK : DAY),
		...(night ? { ...onlyThere(place.day), ...place.dusk } : place.day)
	};
	if (night && place.day.rugs && !place.dusk.rugs)
		palette.rugs = place.day.rugs.map((rug) => rug.map(mixed));
	setPalette(palette);
}
/** What a place has that nowhere else does (blossom, brick) keeps its day colours unless told. */
const onlyThere = (day: Partial<Palette>): Partial<Palette> =>
	Object.fromEntries(Object.entries(day).filter(([key]) => !(key in DUSK)));

function goTo(where: PlaceId) {
	const { layout, flip } = ART[where];
	game.where = where;
	game.rugs = layRugs(layout, flip);
	game.fog = null;
	setLight(where, isDark());
}

export function createPicnic(canvas: HTMLCanvasElement, on: PicnicEvents) {
	const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
	drawOn(ctx);
	const stopWatching = watchThumb(canvas);
	let frame = 0;
	let then = 0;
	let owed = 0;
	let told = '';
	/** How long frames are taking, until there's enough to judge the phone by. */
	let paces: number[] = [];
	/** What the usual frame took at each step down, and whether there's any point in more. */
	const steps: number[] = [];
	let settled = false;
	sharpness.most = 3;
	pen.slow = false;
	/** Paused (the phone was put down), or a test's stopped the clock to move it itself. */
	let held = false;

	/** The start screen: him, showing off, with everyone and everything out of his way. */
	function pose() {
		const go = newGo(game.picnic);
		const { b } = go;
		b.x = 190;
		b.y = 420;
		b.neck.forEach((p, i) => {
			p.x = p.px = 207;
			p.y = p.py = 378 - i * 6;
		});
		b.tower = (['roll', 'melon', 'lam', 'prawn'] as const).map((kind) => ({ kind, drop: 0 }));
		go.loose = go.loose.filter((o) => Math.hypot(o.x - 190, o.y - 420) > 110);
		go.sps = [];
		go.tod = null;
		game.go = go;
		game.mode = 'menu';
	}

	function repaint() {
		clearPlates();
		game.fog = null;
		setLight(game.where, isDark());
		setStage(canvas);
		paint(ctx);
	}

	function finish() {
		play('end');
		hush();
		letGo();
		game.mode = 'over';
		const { cash, best, b } = game.go;
		on.finished({ dollars: cash, best, left: b.tower.length });
	}

	function tellScore() {
		const left = Math.max(0, Math.ceil(game.go.left));
		const now = `${left} ${game.go.cash}`;
		if (now === told) return;
		const second = !told.startsWith(`${left} `);
		told = now;
		if (second && left > 0 && left <= 5) play('tick');
		on.score(left, game.go.cash);
	}

	/**
	 * A phone that can't keep up gets fewer pixels, then flat card too: no shadows on anything
	 * that moves. If neither made any odds the phone's holding every page back to save its
	 * battery, so it all goes back to how it was.
	 */
	function judge(gap: number) {
		if (settled || gap > 200) return;
		paces.push(gap);
		if (paces.length < 90) return;
		const usual = paces.sort((a, b) => a - b)[45];
		paces = [];
		if (usual <= 24) return;
		steps.push(usual);
		if (steps.length === 1) sharpness.most = 2;
		else if (steps.length === 2) pen.slow = true;
		else {
			settled = true;
			if (usual < steps[0] * 0.85) return;
			sharpness.most = 3;
			pen.slow = false;
		}
		repaint();
	}

	function tick(now: number) {
		frame = requestAnimationFrame(tick);
		const gap = now - then;
		then = now;
		if (held || game.mode === 'over') return;
		owed += Math.min(0.05, gap / 1000);
		judge(gap);
		while (owed >= 1 / 60) {
			owed -= 1 / 60;
			step(1 / 60, steer());
			if (game.mode === 'menu') {
				// He stays put, and nobody bothers him.
				Object.assign(game.go.b, { x: 190, y: 420 });
				game.go.mags = [];
				game.go.magIn = [99];
			} else if (game.go.left <= 0) {
				tellScore();
				paint(ctx);
				finish();
				return;
			}
		}
		paint(ctx);
		if (game.mode !== 'play') return;
		chatter(ART[game.where], Math.min(0.05, gap / 1000));
		tellScore();
	}

	const sizes = new ResizeObserver(repaint);
	const light = new MutationObserver(repaint);

	return {
		/** Sets out a day's picnic, with him on the start card. */
		show(picnic: Picnic) {
			hush();
			game.picnic = picnic;
			goTo(picnic.place);
			pose();
			setStage(canvas);
			paint(ctx);
			if (frame) return;
			sizes.observe(canvas);
			light.observe(document.documentElement, { attributeFilter: ['data-mode'] });
			frame = requestAnimationFrame(tick);
			// The words on tags are drawn in the app's own type, once it's here.
			void document.fonts.load('740 20px "Bricolage Display"').then(() => paint(ctx));
		},
		/** From inside a tap: a phone only lets sound start there, and the go may be a moment off. */
		wake,
		/** `waiting` sets it all out but doesn't start the clock: `carryOn` does. */
		start(waiting = false) {
			wake();
			letGo();
			game.go = newGo(game.picnic);
			game.mode = 'play';
			held = waiting;
			owed = 0;
			told = '';
			if (!waiting) listen(ART[game.where]);
			say(196, 330, 'Go go go!', '#ffc46b', 36);
			paint(ctx);
			tellScore();
		},
		/** The phone's been put down mid-go: everything stops where it is, until `carryOn`. */
		pause() {
			if (game.mode !== 'play' || held) return false;
			held = true;
			letGo();
			hush();
			return true;
		},
		carryOn() {
			held = false;
			owed = 0;
			wake();
			listen(ART[game.where]);
		},
		/** What's in the bin so far, for a go that's walked out on. */
		soFar: () => ({ dollars: game.go.cash, best: game.go.best, left: game.go.b.tower.length }),
		/** The top of the sky, for whatever the phone draws above the page. */
		sky: () => P.sky[0],
		/** Where the top of the start card is, in pixels down the canvas. */
		standOn(top: number) {
			game.cardTop = top;
		},
		sound(on: boolean) {
			setSoundOn(on);
			if (!on || game.mode !== 'play') return;
			wake();
			listen(ART[game.where]);
		},
		/** For tests, balance and pictures: hold the clock, and play `seconds` on by itself. */
		hold(on: boolean) {
			held = on;
		},
		playOn(seconds: number, skill = 7) {
			for (let i = 0; i < seconds * 60 && game.go.left > 0; i++) step(1 / 60, autopilot(skill));
			paint(ctx);
			tellScore();
			if (game.go.left <= 0) finish();
		},
		tryOut,
		get go() {
			return game.go;
		},
		destroy() {
			cancelAnimationFrame(frame);
			sizes.disconnect();
			light.disconnect();
			stopWatching();
			closeSound();
			clearPlates();
			game.pieces = {};
			game.fog = null;
		}
	};
}
export type PicnicGame = ReturnType<typeof createPicnic>;

/* ---------- Pictures (tools/make-binchicken-pictures.mjs) ---------- */

const picture = (width: number, height: number, draw: () => void) => {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	onCanvas(canvas, draw);
	return canvas;
};

/** A place's view: wide for picking one, tall for its stamp. */
export function placePicture(where: PlaceId, dark: boolean, tall = false) {
	const { where: was, scale } = game;
	game.where = where;
	// Its moving parts are cut for the size they're drawn.
	game.scale = 4 / density();
	game.pieces = {};
	setLight(where, dark);
	const middle = ART[where].focus ?? 172;
	const canvas = tall
		? picture(369, 459, () => {
				g.scale(2.85, 2.85);
				g.translate(-(middle - 65), 8);
				paintGround(middle - 66, -8, 132, 172, true);
			})
		: picture(936, 636, () => {
				g.scale(3.9, 3.9);
				g.translate(-78, 8);
				paintGround(78, -8, 240, 163, true);
			});
	Object.assign(game, { where: was, scale, pieces: {} });
	return canvas;
}

export function foodPicture(kind: FoodId, width: number, height: number) {
	setPalette(DAY);
	clearPlates();
	return picture(144, 114, () => {
		g.scale(3, 3);
		food(kind, 24, 32, 0, Math.min(1.2, 40 / width, 28 / (height + 5)));
	});
}
