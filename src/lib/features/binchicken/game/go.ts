/**
 * One thirty-second go, a sixtieth of a second at a time: the bird, his pile and his neck, the
 * food, the bin, Nanna and the magpie. What's particular to a place is in places/, and the kinds
 * of trouble several places share are in trouble.ts.
 */
import { foodOf, ICY_LASTS, tripWorth, worth, type FoodId } from '../food.js';
import { GO_SECONDS, shuffled, type Picnic } from '../picnic.js';
import { beakTip, mass, towerH } from './cast.js';
import { ART } from './places/index.js';
import { SND, type SoundName } from './sounds.js';
import { BIN, calm, clamp, game, mix, seeded, TAU, W } from './state.js';
import type { Bird, Go, Loose, Rug, Spot, Stacked } from './types.js';

export function play(name: SoundName, ...how: number[]) {
	if (!game.quiet && game.mode === 'play') (SND[name] as (...how: number[]) => void)(...how);
}

/* ---------- Setting out ---------- */

export const put = (kind: FoodId, x: number, y: number): Loose => ({
	kind,
	x,
	y,
	z: 0,
	vx: 0,
	vy: 0,
	vz: 0,
	r: 0,
	vr: 0,
	wait: 0,
	grow: 1
});

/** Somewhere on a rug, with a bit of room around it. */
function place(kind: FoodId, rug: Rug, rnd: () => number, others: Loose[]): Loose {
	let x = 0;
	let y = 0;
	const crowded = () =>
		others.some((o) => Math.hypot(x - o.x, (y - o.y) * 1.3) < (foodOf(o.kind).shout ? 44 : 31));
	for (let tries = 0; tries < 25; tries++) {
		x = rug.x + (rnd() - 0.5) * rug.w * 1.15;
		y = rug.y + (rnd() - 0.42) * rug.h * 1.15;
		if (!crowded()) break;
	}
	return put(kind, clamp(x, 26, W - 26), y);
}

export function newGo(picnic: Picnic): Go {
	const where = picnic.place;
	const rnd = seeded(picnic.number * 977 + 13 + where.length * 41 + where.charCodeAt(1));
	const [, hers] = game.rugs;
	const home = { x: hers.x + (hers.x > 195 ? 42 : -42), y: hers.y - 40 };
	const again = picnic.food.filter((kind) => foodOf(kind).dollars > 0 && !foodOf(kind).once);
	const s: Go = {
		rnd,
		t: 0,
		left: GO_SECONDS,
		cash: 0,
		loose: [],
		bits: [],
		pops: [],
		shake: 0,
		spawnIn: 1.2,
		bank: [],
		best: null,
		jolt: 0,
		again: ['chips', 'prawn', 'chips', ...again, 'thong'],
		b: {
			x: 196,
			y: 560,
			vx: 0,
			vy: 0,
			face: 1,
			walk: 0,
			neck: Array.from({ length: 10 }, (_, i) => ({
				x: 212,
				y: 522 - i * 6,
				px: 212,
				py: 522 - i * 6
			})),
			look: 0,
			tower: [],
			lean: 0,
			leanV: 0,
			held: null,
			heldT: 0,
			stun: 0,
			honk: 0,
			flap: 0,
			hug: 0
		},
		n: {
			...home,
			home,
			face: home.x > 195 ? -1 : 1,
			state: 'sit',
			t: 0,
			walk: 0,
			swing: 0,
			say: 0,
			words: ''
		},
		mags: [],
		magIn: [4.2 + rnd() * 1.5],
		sps: [],
		tod: null
	};

	if (picnic.nuisance === 'magpie') s.magIn.push(7);
	if (picnic.nuisance === 'sprinkler') s.sps.push({ x: 200, y: 392, a: 0, w: 1.7 });
	if (picnic.nuisance === 'toddler')
		s.tod = { x: 60, y: 560, face: 1, walk: 0, t: 0, state: 'run', say: 0 };

	// The prize on Nanna's rug, then fourteen things about the rugs and a few on the grass.
	s.loose.push(put(picnic.prize, hers.x + 2, hers.y + 10));
	const packed: FoodId[] = ['chips', 'prawn', 'chips', ...picnic.food, ...again];
	shuffled([...packed.slice(0, 13), 'keys' as const], rnd).forEach((kind, i) =>
		s.loose.push(place(kind, game.rugs[i % 4], rnd, s.loose))
	);
	for (const kind of ['chips', 'chips', again[0], 'thong'] as const)
		s.loose.push(put(kind, 50 + rnd() * 290, 170 + rnd() * 400));
	ART[where].start?.(s);
	return s;
}

/* ---------- Things that happen ---------- */

export function puff(x: number, y: number, n: number, colours: string[], speed = 90) {
	for (let i = 0; i < n; i++) {
		const a = Math.random() * TAU;
		const v = speed * (0.4 + Math.random());
		game.go.bits.push({
			x,
			y,
			vx: Math.cos(a) * v,
			vy: Math.sin(a) * v - 60,
			life: 0.5 + Math.random() * 0.6,
			c: colours[i % colours.length],
			s: 2 + Math.random() * 3.5,
			r: Math.random() * 6
		});
	}
}

/** Words that come up on a snipped tag and float off. */
export const say = (x: number, y: number, words: string, c = '#fbf3e2', s = 22) =>
	game.go.pops.push({ x, y, words, c, s, t: 0 });

/** The top of the pile goes flying. */
function spill(count: number, dx = 0) {
	const b = game.go.b;
	for (let i = 0; i < count; i++) {
		const it = b.tower.pop();
		if (!it) return;
		const o = put(it.kind, it.px ?? b.x, b.y + 4);
		o.age = it.age;
		o.z = b.y - (it.py ?? b.y - 50);
		o.vx = dx * 120 + (Math.random() - 0.5) * 190;
		o.vy = (Math.random() - 0.5) * 130;
		o.vz = 90 + Math.random() * 90;
		o.vr = (Math.random() - 0.5) * 14;
		o.wait = 0.75;
		game.go.loose.push(o);
	}
}

/** Whacked, swooped or run over: he loses `count` things and sees stars for `stun` seconds. */
export function hurt(count: number, dx: number, stun: number) {
	const b = game.go.b;
	if (b.held) {
		b.tower.push({ kind: b.held.kind, age: b.held.age, drop: 0 });
		b.held = null;
		count++;
	}
	spill(count, dx);
	b.stun = stun;
	b.honk = 0.4;
	b.vx += dx * 260;
	b.vy += 60;
	puff(b.x, b.y - 40, 14, ['#fff8e8', '#f3e4c4', '#3a3234', '#ffc46b']);
	game.go.shake = calm ? 0 : 7;
	play('honk');
}

/** How close the pile is to going: 1 is gone. */
export const tipping = (b: Bird) =>
	b.tower.length ? (Math.abs(b.lean) * Math.min(1.5, 0.35 + towerH(b) / 88)) / 1.18 : 0;

/* ---------- A sixtieth of a second ---------- */

export function step(dt: number, stick: Spot) {
	const s = game.go;
	const b = s.b;
	s.t += dt;
	if (!game.quiet) game.tide += dt;
	if (game.mode === 'play') s.left -= dt;
	b.stun -= dt;
	b.honk -= dt;
	b.flap -= dt;
	b.hug -= dt;
	s.n.say -= dt;
	s.jolt -= dt;
	s.shake *= 0.88;

	const speedWas = b.vx;
	walk(s, dt, b.stun > 0 ? { x: 0, y: 0 } : stick);
	sway(b, dt, (b.vx - speedWas) / dt);
	reach(s, dt);
	carry(s, dt);
	unload(s, dt);
	putOut(s, dt);
	settle(s, dt);
	chase(s, dt);
	swoop(s, dt);
	soak(s, dt);
	if (game.mode === 'play') ART[game.where].step?.(s, dt);
	toddle(s, dt);

	for (const p of s.bits) {
		p.life -= dt;
		p.vy += 260 * dt;
		p.x += p.vx * dt;
		p.y += p.vy * dt;
		p.vx *= 0.97;
		p.r += dt * 5;
	}
	s.bits = s.bits.filter((p) => p.life > 0);
	for (const p of s.pops) p.t += dt;
	s.pops = s.pops.filter((p) => p.t < 1.1);
}

/** A heavy pile slows him down. */
function walk(s: Go, dt: number, go: Spot) {
	const b = s.b;
	const top = (212 / (1 + 0.145 * mass(b))) * (b.hug > 0 ? 0.35 : 1) * (s.slow ?? 1);
	const grip = 1 - Math.exp(-dt * (go.x || go.y ? 8.5 : 7) * (s.grip ?? 1));
	b.vx += (go.x * top - b.vx) * grip;
	b.vy += (go.y * top * 0.86 - b.vy) * grip;
	b.x = clamp(b.x + b.vx * dt, 24, W - 24);
	b.y = clamp(b.y + b.vy * dt, 160, 694);
	if (Math.abs(b.vx) > 14) b.face = mix(b.face, Math.sign(b.vx), 1 - Math.exp(-dt * 16));
	if (Math.abs(b.face) < 0.12) b.face = 0.12 * Math.sign(b.face || 1);
	b.walk += Math.hypot(b.vx, b.vy) * dt * 0.095;
	b.go = go;
}

/** The pile is a pendulum stood on its end: the taller it is, the slower it rights itself. */
function sway(b: Bird, dt: number, push: number) {
	const h = towerH(b);
	const om = 9.5 / (1 + h / 95);
	const shove = push * 0.034 * Math.min(1.15, 0.45 + h / 130);
	b.leanV += (-om * om * b.lean - 2 * 0.17 * om * b.leanV - shove) * dt;
	b.lean += b.leanV * dt;
	if (tipping(b) > 1) {
		spill(b.tower.length > 5 ? 2 : 1, Math.sign(b.lean) * 0.4);
		b.lean *= 0.55;
		b.leanV *= 0.2;
		say(b.x, b.y - 100, 'Whoops', '#fbf3e2', 18);
		play('topple');
	}
	for (const it of b.tower) it.drop = Math.max(0, it.drop - dt * 6);
}

/** What his beak's after: the nearest thing he could get to. */
function nearest(s: Go): Loose | null {
	const b = s.b;
	if (b.held || b.stun > 0 || b.tower.length >= 14) return null;
	let best: Loose | null = null;
	let close = 66;
	for (const o of s.loose) {
		if (o.wait > 0 || o.z > 3) continue;
		const d = Math.hypot(o.x - (b.x + b.face * 10), (o.y - b.y) * 1.15);
		if (d < close) {
			close = d;
			best = o;
		}
	}
	return best;
}

/** The neck: a floppy chain, hung from his shoulders, that wants whatever's nearest. */
function reach(s: Go, dt: number) {
	const b = s.b;
	const neck = b.neck;
	const last = neck.length - 1;
	const base = { x: b.x + 17 * b.face, y: b.y - 42 };
	const want = nearest(s);
	const heavy = Math.min(1, mass(b) / 6);
	const wander = Math.sin(s.t * 3.3) * 9 + Math.sin(s.t * 7.1) * 4;
	const pull = want ? 0.012 : b.stun > 0 ? 0.004 : b.held ? 0.075 : 0.03;
	neck.forEach((p, i) => {
		if (!i) {
			p.x = base.x;
			p.y = base.y;
			return;
		}
		const k = i / last;
		const vx = (p.x - p.px) * 0.93;
		const vy = (p.y - p.py) * 0.93;
		p.px = p.x;
		p.py = p.y;
		// Where he'd hold it, if it did as it was told: an S, or over his shoulder with a beakful.
		const [restX, restY] = b.held
			? [base.x - b.face * 34 * k, base.y - 46 * k - 12 * Math.sin(k * 3)]
			: [
					base.x + b.face * (15 * Math.sin(k * 4.4) + 9 * k) + wander * k * k,
					base.y - 52 * k + heavy * 16 * k
				];
		p.x += vx + (restX - p.x) * pull;
		p.y += vy + (restY - p.y) * pull + 420 * dt * dt;
	});
	const head = neck[last];
	if (want) {
		head.x += (want.x - Math.cos(b.look) * 25 - head.x) * 0.17;
		head.y += (want.y - 13 - Math.sin(b.look) * 25 - head.y) * 0.17;
	}
	holdJoints(neck);

	const nod = head.x - head.px;
	const ahead = b.face > 0 ? 0.35 : Math.PI - 0.35;
	const overShoulder = b.face > 0 ? -2.3 : -0.84;
	const aim = want
		? Math.atan2(want.y - 4 - head.y, want.x - head.x)
		: b.held
			? overShoulder
			: ahead + nod * 0.05;
	const turn = ((aim - b.look + Math.PI * 3) % TAU) - Math.PI;
	b.look += turn * (1 - Math.exp(-dt * 15));
	googly(b, nod, head.y - head.py);
	if (want) snatch(s, want);
}

/** Each joint stays seven from the last, however it's pulled about. */
function holdJoints(neck: Spot[]) {
	for (let again = 0; again < 7; again++)
		for (let i = 1; i < neck.length; i++) {
			const a = neck[i - 1];
			const c = neck[i];
			const dx = c.x - a.x;
			const dy = c.y - a.y;
			const d = Math.hypot(dx, dy) || 1;
			const e = (d - 7) / d;
			// The first one's fixed to his shoulders, so the next does all the moving.
			const share = i === 1 ? 0 : 0.5;
			a.x += dx * e * share;
			a.y += dy * e * share;
			c.x -= dx * e * (1 - share);
			c.y -= dy * e * (1 - share);
		}
}

/** The googly eye has its own ideas. */
function googly(b: Bird, hx: number, hy: number) {
	const e = (b.eye ??= { x: 0, y: 2, vx: 0, vy: 0 });
	e.vx = (e.vx - (hx - (e.hx ?? 0)) * 0.5 - e.x * 0.05) * 0.9;
	e.vy = (e.vy - (hy - (e.hy ?? 0)) * 0.5 + 0.16 - e.y * 0.05) * 0.9;
	e.hx = hx;
	e.hy = hy;
	e.x += e.vx;
	e.y += e.vy;
	const d = Math.hypot(e.x, e.y);
	if (d > 2.9) {
		e.x *= 2.9 / d;
		e.y *= 2.9 / d;
		e.vx *= -0.35;
		e.vy *= -0.35;
	}
}

/** Got it, if the beak's there. Off Nanna's rug, she'll have something to say. */
function snatch(s: Go, want: Loose) {
	const { b, n } = s;
	const tip = beakTip(b);
	if (Math.hypot(tip.x - want.x, tip.y - (want.y - 5)) >= 17) return;
	s.loose.splice(s.loose.indexOf(want), 1);
	b.held = want;
	b.heldT = 0;
	play('grab');
	const [, hers] = game.rugs;
	if (Math.hypot(want.x - hers.x, want.y - hers.y) < 78 && n.state !== 'chase') {
		const { shout } = foodOf(want.kind);
		n.state = 'chase';
		n.t = shout ? 6.5 : 3.6;
		n.say = 1.2;
		n.words = shout ?? 'OI!';
	}
}

/** Over his shoulder and onto the pile; and icy poles don't last. */
function carry(s: Go, dt: number) {
	const b = s.b;
	if (b.held && (b.heldT += dt) > 0.24) {
		const { kind, age } = b.held;
		b.tower.push({ kind, age, drop: 1 });
		b.held = null;
		b.leanV += (Math.random() - 0.5) * 1.6;
		play('stack', b.tower.length);
		const { dud } = foodOf(kind);
		if (dud) say(b.x, b.y - 100, dud, '#fbf3e2', 17);
	}
	for (const it of b.tower) if (it.kind === 'icy') melt(s, it, dt);
}

function melt(s: Go, it: Stacked, dt: number) {
	const b = s.b;
	const was = it.age ?? 0;
	it.age = was + dt;
	if (Math.floor(was * 3) !== Math.floor(it.age * 3))
		s.bits.push({
			x: it.px ?? b.x,
			y: it.py ?? b.y - 50,
			vx: (Math.random() - 0.5) * 20,
			vy: 10,
			life: 0.6,
			c: ['#ef3f6b', '#ffc93c', '#35b0a7'][Math.floor(it.age * 3) % 3],
			s: 2.4,
			r: 0
		});
	if (it.age >= ICY_LASTS) {
		it.kind = 'stick';
		say(b.x, b.y - 100, 'Melted', '#fbf3e2', 17);
	}
}

/** Into the bin, one after another. Only what's in there counts. */
function unload(s: Go, dt: number) {
	const b = s.b;
	const there = Math.hypot(b.x - BIN.x, (b.y - BIN.y) * 1.2) < 50;
	if (b.tower.length && b.stun <= 0 && there) {
		const kinds = b.tower.map((it) => it.kind);
		const dollars = tripWorth(
			b.tower.reduce((sum, it) => sum + worth(it.kind, it.age), 0),
			kinds.length
		);
		b.tower.forEach((it, i) =>
			s.bank.push({ kind: it.kind, x: it.px ?? b.x, y: it.py ?? b.y - 50, t: -i * 0.06, i })
		);
		b.tower = [];
		b.lean = 0;
		b.leanV = 0;
		b.flap = 0.4;
		s.cash += dollars;
		s.jolt = 0.4;
		say(BIN.x, BIN.y - 78, '$' + dollars, '#ffc46b', 36);
		if (kinds.length > 2) say(BIN.x, BIN.y - 108, kinds.length + ' in one trip', '#fbf3e2', 16);
		if (!s.best || dollars > s.best.dollars) s.best = { dollars, kinds };
	}
	for (const o of s.bank) {
		const was = o.t;
		o.t += dt;
		if (was < 0 && o.t >= 0) play('bank', o.i);
	}
	s.bank = s.bank.filter((o) => o.t < 0.32);
}

/** More food, as it goes. */
function putOut(s: Go, dt: number) {
	s.spawnIn -= dt;
	if (s.spawnIn >= 0 || s.loose.length >= 24) return;
	s.spawnIn = 1.15;
	const kind = s.again[Math.floor(s.rnd() * s.again.length)];
	const o = place(kind, game.rugs[Math.floor(s.rnd() * 4)], s.rnd, s.loose);
	o.grow = 0;
	s.loose.push(o);
}

/** Whatever's in the air comes down, bounces once and lies there. */
function settle(s: Go, dt: number) {
	for (const o of s.loose) {
		o.grow = Math.min(1, o.grow + dt * 5);
		o.wait -= dt;
		if (o.z > 0 || o.vz) {
			o.vz -= 620 * dt;
			o.z += o.vz * dt;
			o.x += o.vx * dt;
			o.y += o.vy * dt;
			o.r += o.vr * dt;
			if (o.z <= 0) land(o);
		}
		o.x = clamp(o.x, 22, W - 22);
		o.y = clamp(o.y, 162, 690);
	}
}

function land(o: Loose) {
	o.z = 0;
	if (o.vz < -90) {
		o.vz *= -0.35;
		o.vx *= 0.5;
		o.vy *= 0.5;
		o.vr *= 0.5;
		return;
	}
	o.vz = o.vx = o.vy = 0;
	o.r = clamp(((o.r + 1) % 2) - 1, -0.4, 0.4);
}

/** Nanna: sits by her rug until something goes off it. */
function chase(s: Go, dt: number) {
	const { b, n } = s;
	n.t -= dt;
	n.swing = Math.max(0, n.swing - dt * 2.4);
	const goal = n.state === 'chase' ? b : n.home;
	const dx = goal.x - n.x;
	const dy = goal.y - n.y;
	const d = Math.hypot(dx, dy);
	const back = (words: string) => {
		n.state = 'back';
		n.say = 1;
		n.words = words;
	};
	if (n.state === 'chase') {
		if (d < 34 && b.stun <= 0 && n.swing <= 0) {
			n.swing = 1;
			back('SHOO!');
			hurt(99, Math.sign(dx) || 1, 1.05);
			play('whack');
		} else if (n.t < 0) back('Hmph.');
	} else if (d < 6) n.state = 'sit';
	if (n.state !== 'sit' && d > 4) {
		const v = n.state === 'chase' ? 131 : 78;
		n.x += (dx / d) * v * dt;
		n.y += (dy / d) * v * dt;
		n.walk += dt * 13;
		if (Math.abs(dx) > 8) n.face = Math.sign(dx);
	}
}

/** Magpies: a shadow follows him, stops, and then they're there. */
function swoop(s: Go, dt: number) {
	const b = s.b;
	s.magIn = s.magIn.map((t, i) => {
		if (t - dt >= 0) return t - dt;
		s.mags.push({ t: 0, warn: 0.95, dive: 0.72, x: b.x, y: b.y, dir: s.rnd() < 0.5 ? 1 : -1 });
		return 5.2 + s.rnd() * 2.6 + i;
	});
	for (const m of s.mags) {
		const was = m.t;
		m.t += dt;
		if (m.t < m.warn * 0.62) {
			m.x = mix(m.x, b.x, 1 - Math.exp(-dt * 9));
			m.y = mix(m.y, b.y, 1 - Math.exp(-dt * 9));
		}
		if (was < m.warn && m.t >= m.warn) play('swoop');
		const low = m.warn + m.dive / 2;
		const hit = Math.hypot(b.x - m.x, (b.y - m.y) * 1.5) < 31;
		if (was < low && m.t >= low && b.stun <= 0 && hit) {
			hurt(Math.ceil(b.tower.length / 2), m.dir, 0.55);
			say(b.x, b.y - 104, 'Swooped!', '#fbf3e2', 20);
		}
	}
	s.mags = s.mags.filter((m) => m.t < m.warn + m.dive);
}

/** Sprinklers: they shove, and the pile doesn't like it. */
function soak(s: Go, dt: number) {
	const b = s.b;
	for (const p of s.sps) {
		p.a = (p.a + p.w * dt) % TAU;
		p.wet = (p.wet ?? 0) - dt;
		const dx = b.x - p.x;
		const dy = (b.y - p.y) / 0.68;
		const d = Math.hypot(dx, dy) || 1;
		const off = Math.abs(((Math.atan2(dy, dx) - p.a + Math.PI * 3) % TAU) - Math.PI);
		if (d >= 126 || off >= 0.17) continue;
		b.vx += (dx / d) * 900 * dt;
		b.vy += (dy / d) * 700 * dt;
		b.leanV += Math.sign(dx) * 16 * dt;
		if (p.wet < 0) {
			p.wet = 0.5;
			b.honk = 0.25;
			puff(b.x, b.y - 40, 10, ['#fff8e8', '#8fd0d6', '#5fb3c0']);
			play('wet');
		}
	}
}

/** The toddler only wants a cuddle. */
function toddle(s: Go, dt: number) {
	const o = s.tod;
	if (!o) return;
	const b = s.b;
	o.t -= dt;
	o.say -= dt;
	if (o.state === 'run') {
		const dx = b.x - o.x;
		const dy = b.y - o.y;
		const d = Math.hypot(dx, dy) || 1;
		o.x += (dx / d) * 88 * dt;
		o.y += (dy / d) * 88 * dt;
		o.walk += dt * 15;
		o.face = Math.sign(dx) || 1;
		if (d < 26) {
			o.state = 'hug';
			o.t = 1.3;
			o.say = 1.3;
			b.hug = 1.3;
			b.honk = 0.4;
			b.leanV += o.face * 2.2;
			play('honk');
		}
	} else if (o.state === 'hug') {
		o.x = b.x - o.face * 15;
		o.y = b.y + 2;
		if (o.t < 0) {
			o.state = 'rest';
			o.t = 2.6;
		}
	} else {
		o.x = clamp(o.x - o.face * 34 * dt, 24, W - 24);
		o.walk += dt * 7;
		if (o.t < 0) o.state = 'run';
	}
}
