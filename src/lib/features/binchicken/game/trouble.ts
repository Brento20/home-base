/** Trouble that comes in more than one costume. Who's wearing it is in passersby.ts. */
import { foodOf } from '../food.js';
import { hurt, play, puff, put, say } from './go.js';
import { flat } from './scenery.js';
import { at, inked, poly, shade } from './scissors.js';
import type { SoundName } from './sounds.js';
import { clamp, W } from './state.js';
import type { Crook, Crosser, Go, Loose, Point, Standing } from './types.js';

/* ---------- Things that cross ---------- */

/** A shout at the edge, then straight through: bikes, dodgems, roos. */
interface Crossing {
	/** How far down the grass they cross. */
	lanes: number[];
	speed: number;
	/** Seconds between them, and before the first. */
	every: number;
	first?: number;
	/** How many at once; every second one comes from the other side. */
	pack?: number;
	/** They bounce, and he can duck under. */
	hop?: boolean;
	shout?: string;
	sound?: SoundName;
	/** What he's told when they hit him. */
	words: string;
}

export function crossing(s: Go, dt: number, o: Crossing) {
	const { b, rnd } = s;
	const cross = (s.cross ??= []);
	s.crossIn = (s.crossIn ?? o.first ?? 2.6) - dt;
	if (s.crossIn < 0) {
		s.crossIn = o.every + rnd() * 1.6;
		const [near, next = near] = [...o.lanes].sort((a, c) => Math.abs(a - b.y) - Math.abs(c - b.y));
		const dir = rnd() < 0.5 ? 1 : -1;
		const lane = rnd() < 0.7 ? near : next;
		for (let i = 0; i < (o.pack ?? 1); i++) {
			const way = i % 2 ? -dir : dir;
			cross.push({
				x: way > 0 ? -34 : W + 34,
				y: i ? next : lane,
				dir: way,
				t: -0.85 - i * 0.35,
				n: Math.floor(rnd() * 5),
				z: 0,
				hit: false
			});
		}
		if (o.shout) say(dir > 0 ? 40 : W - 40, lane - 34, o.shout, '#fbf3e2', 17);
		if (o.sound) play(o.sound);
	}
	for (const c of cross) {
		c.t += dt;
		if (c.t < 0) continue;
		c.x += c.dir * o.speed * dt;
		c.z = o.hop ? Math.abs(Math.sin(c.t * 5.4)) * 40 : 0;
		const touching = c.z < 20 && Math.abs(c.x - b.x) < 25 && Math.abs(c.y - b.y) < 17;
		if (c.hit || b.stun > 0 || !touching) continue;
		c.hit = true;
		hurt(Math.ceil(b.tower.length / 2), c.dir, 0.6);
		say(b.x, b.y - 104, o.words, '#fbf3e2', 20);
		play('whack');
	}
	s.cross = cross.filter((c) => c.t < 0 || (c.x > -60 && c.x < W + 60));
}

const ARROW: Point[] = [
	[-8, -10],
	[4, -10],
	[12, 0],
	[4, 10],
	[-8, 10],
	[-1, 0]
];

export function crossList(s: Go, t: number, list: Standing, draw: (c: Crosser, t: number) => void) {
	for (const c of s.cross ?? []) {
		const coming = () =>
			inked(71, () => {
				const x = (c.dir > 0 ? 14 : W - 14) + Math.sin(t * 16) * 3 * c.dir;
				at(x, c.y - 8, () => poly(ARROW, '#e8472a'), c.dir > 0 ? 0 : Math.PI);
			});
		const crossingNow = () => {
			shade(c.x, c.y, 15, 5, 24);
			inked(72 + c.n, () => at(c.x, c.y - c.z, () => draw(c, t), 0, c.dir, 1));
		};
		list.push([c.y, c.t < 0 ? coming : crossingNow]);
	}
}

/* ---------- Things that pinch ---------- */

/** Dogs want the top of his pile; squirrels and pigeons want what's on the rugs. */
type Pinching = {
	many: number;
	speed: number;
	/** Seconds before they give up, and off the grass between tries. */
	patience: number;
	rest: number;
} & (
	| { from: 'back'; words: string }
	| {
			from: 'rugs';
			/** Seconds over a mouthful, or to pick it up. */
			eats: number;
			/** How close he can get before it's off. */
			shy: number;
			/** Eats it there and flies away, rather than running off with it. */
			flies?: boolean;
	  }
);

/** Heads somewhere, and says how far there was to go. */
function trot(c: Crook, x: number, y: number, speed: number, dt: number) {
	const dx = x - c.x;
	const dy = y - c.y;
	const d = Math.hypot(dx, dy) || 1;
	c.x += (dx / d) * Math.min(speed * dt, d);
	c.y += (dy / d) * Math.min(speed * dt, d);
	if (Math.abs(dx) > 4) c.face = Math.sign(dx);
	c.walk += dt * speed * 0.12;
	return d;
}

function leave(s: Go, c: Crook) {
	c.state = 'run';
	c.exit = { x: c.x < W / 2 ? -36 : W + 36, y: clamp(c.y + (s.rnd() - 0.5) * 90, 190, 660) };
}

export function pinching(s: Go, dt: number, o: Pinching) {
	const { b, rnd } = s;
	s.crooks ??= Array.from({ length: o.many }, (_, i) => ({
		x: i % 2 ? W + 30 : -30,
		y: 230 + i * 110,
		face: i % 2 ? -1 : 1,
		state: 'away',
		t: 1.4 + i * 1.7,
		walk: i,
		z: 0,
		vx: 0,
		eat: 0,
		peck: false,
		to: null,
		stroll: null,
		exit: { x: -36, y: 300 },
		bag: null
	}));
	for (const c of s.crooks) {
		c.t -= dt;
		if (c.state === 'away') {
			c.z = 0;
			if (c.t >= 0) continue;
			c.state = 'go';
			c.t = o.patience;
			c.to = null;
		} else if (c.state === 'go') {
			if (o.from === 'back') offHisBack(s, c, dt, o);
			else if (Math.hypot(b.x - c.x, b.y - c.y) >= o.shy) offTheRugs(s, c, dt, o);
			else if (o.flies) {
				c.state = 'fly';
				c.vx = Math.sign(c.x - b.x || 1) * 90;
				play('flap');
			} else leave(s, c);
		} else if (c.state === 'fly') {
			c.z += 150 * dt;
			c.x += c.vx * dt;
			c.y -= 12 * dt;
			if (c.z <= 330) continue;
			c.state = 'away';
			c.t = 1.6 + rnd() * 1.6;
			c.x = rnd() < 0.5 ? -30 : W + 30;
			c.y = 200 + rnd() * 380;
		} else {
			if (o.from === 'rugs') bumped(s, c);
			if (trot(c, c.exit.x, c.exit.y, o.speed * 1.12, dt) >= 8) continue;
			c.state = 'away';
			c.bag = null;
			c.t = o.rest + rnd() * 1.5;
			c.y = 200 + rnd() * 380;
		}
	}
}

/** Trots about until there's a pile worth having, then takes the top of it. */
function offHisBack(s: Go, c: Crook, dt: number, o: Extract<Pinching, { from: 'back' }>) {
	const { b, rnd } = s;
	if (b.tower.length >= 2 && b.stun <= 0) {
		const side = b.x - 16 * Math.sign(b.x - c.x || 1);
		if (trot(c, side, b.y + 3, o.speed, dt) < 9) {
			c.bag = b.tower.pop() ?? null;
			b.leanV += c.face * 1.6;
			say(b.x, b.y - 104, o.words, '#fbf3e2', 19);
			play('bark');
			leave(s, c);
			return;
		}
	} else {
		c.stroll ??= { x: 60 + rnd() * 270, y: 210 + rnd() * 380 };
		if (trot(c, c.stroll.x, c.stroll.y, o.speed * 0.45, dt) < 6) c.stroll = null;
	}
	if (c.t < 0) leave(s, c);
}

/** Picks something nobody else is after, gets to it, and eats it or takes it. */
function offTheRugs(s: Go, c: Crook, dt: number, o: Extract<Pinching, { from: 'rugs' }>) {
	if (!c.to || !s.loose.includes(c.to)) {
		const taken = (f: Loose) => s.crooks?.some((q) => q !== c && q.to === f);
		const all = s.loose.filter(
			(f) => foodOf(f.kind).dollars && !foodOf(f.kind).shout && f.z < 2 && !taken(f)
		);
		c.to = all[Math.floor(s.rnd() * all.length)] ?? null;
		c.eat = o.eats;
		if (!c.to) return;
	}
	c.peck = trot(c, c.to.x - c.face * 13, c.to.y + 2, o.speed, dt) < 5;
	if (!c.peck) return;
	c.eat -= dt;
	if (c.eat >= 0) return;
	s.loose.splice(s.loose.indexOf(c.to), 1);
	if (o.flies) puff(c.to.x, c.to.y - 6, 8, ['#e8c48a', '#fff8e8', '#c98843'], 50);
	else {
		c.bag = c.to;
		leave(s, c);
	}
	c.to = null;
}

/** Caught up with it: it lets go. */
function bumped(s: Go, c: Crook) {
	if (!c.bag || Math.hypot(s.b.x - c.x, s.b.y - c.y) >= 30) return;
	const f = put(c.bag.kind, c.x, c.y);
	Object.assign(f, { vz: 120, vx: c.face * 40, z: 8, wait: 0.4 });
	s.loose.push(f);
	c.bag = null;
	play('squeak');
}

export function crookList(s: Go, t: number, list: Standing, draw: (c: Crook, t: number) => void) {
	for (const c of s.crooks ?? [])
		if (c.state !== 'away')
			list.push([
				c.y,
				() => {
					if (c.z < 60) shade(c.x, c.y, 9, 4, 14);
					inked(81, () => at(c.x, c.y - c.z, () => draw(c, t), 0, c.face, 1));
				}
			]);
}

/* ---------- Wind ---------- */

/** Leaves start to move, and then it pushes the pile. */
export function windy(s: Go, dt: number, o: { first?: number; gap?: number; push?: number } = {}) {
	const w = (s.wind ??= { t: -(o.first ?? 3), dir: 1, len: 1.5 });
	w.t += dt;
	if (w.t > 1 + w.len) {
		w.t = -(o.gap ?? 2.4) - s.rnd() * 1.4;
		w.dir = s.rnd() < 0.5 ? 1 : -1;
	}
	w.on = w.t > 0.7 && w.t < 0.7 + w.len;
	if (!w.on || s.b.stun > 0) return;
	s.b.leanV += w.dir * (o.push ?? 7.5) * dt;
	s.b.vx += w.dir * 90 * dt;
}

const LEAF: Point[] = [
	[-6, 0],
	[0, -3],
	[6.5, 0],
	[0, 3]
];
export function windBits(s: Go, colours: string[], n = 14) {
	const w = s.wind;
	if (!w || w.t < 0) return;
	flat(() => {
		for (let i = 0; i < n; i++) {
			const start = ((i * 0.618) % 1) * 520;
			const x = ((start + w.t * (330 + (i % 5) * 60)) % 520) - 60;
			const y = 170 + ((i * 97) % 500) + Math.sin(w.t * 6 + i) * 9;
			const leaf = () => poly(LEAF, colours[i % colours.length]);
			at(w.dir > 0 ? x : W - x, y, leaf, w.t * 9 + i);
		}
	});
}
