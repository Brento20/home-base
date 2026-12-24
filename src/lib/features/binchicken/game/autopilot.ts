/** Plays a go by itself: to check scores are about right everywhere, and to set up pictures. */
import { foodOf } from '../food.js';
import type { Picnic } from '../picnic.js';
import { towerH } from './cast.js';
import { newGo, step } from './go.js';
import { BIN, clamp, game } from './state.js';
import type { Spot, Trip } from './types.js';

/** The dearest thing that isn't too far. */
function goodPick(skill: number): Spot | null {
	const { b, loose } = game.go;
	let pick: Spot | null = null;
	let best = Infinity;
	for (const o of loose) {
		const { dollars, shout } = foodOf(o.kind);
		if (dollars < 1 || (skill < 6 && shout)) continue;
		const d = Math.hypot(o.x - b.x, o.y - b.y) - dollars * 9;
		if (d >= best) continue;
		best = d;
		pick = { x: o.x - b.face * 26, y: o.y + 8 };
	}
	return pick;
}

/** `skill` is roughly how many things it stacks before heading for the bin. */
export function autopilot(skill = 5): Spot {
	const { b, n, mags, left } = game.go;
	const full = b.tower.length >= skill || (b.tower.length && left < 5.5);
	let to = full ? { x: BIN.x, y: BIN.y - 6 } : goodPick(skill);
	if (!to) return { x: 0, y: 0 };
	const magpie = mags.some(
		(m) => m.t < m.warn + 0.35 && m.t > m.warn * 0.5 && Math.hypot(b.x - m.x, b.y - m.y) < 46
	);
	if (magpie) to = { x: b.x + (b.x > 195 ? -80 : 80), y: b.y };
	if (n.state === 'chase' && Math.hypot(b.x - n.x, b.y - n.y) < 70)
		to = { x: b.x + (b.x - n.x) * 2, y: b.y + (b.y - n.y) * 2 + 50 };
	const dx = to.x - b.x;
	const dy = to.y - b.y;
	const d = Math.hypot(dx, dy) || 1;
	const k = Math.min(1, d / 26) * clamp(1.1 - towerH(b) / 420, 0.6, 1);
	return { x: (dx / d) * k, y: (dy / d) * k };
}

/** A whole go, worked out without drawing it. */
export function tryOut(picnic: Picnic, skill: number): { dollars: number; best: Trip | null } {
	const { go, mode } = game;
	Object.assign(game, { quiet: true, mode: 'play', go: newGo(picnic) });
	while (game.go.left > 0) step(1 / 60, autopilot(skill));
	const { cash, best } = game.go;
	Object.assign(game, { quiet: false, mode, go });
	return { dollars: cash, best };
}
