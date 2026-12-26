import { describe, expect, it } from 'vitest';
import { land, LANDINGS, landingsFor } from './board/landings.js';
import { rackX, TRAY } from './board/tray-size.js';

describe('how the tiles land', () => {
	it('gives a game three different landings', () => {
		for (let i = 0; i < 200; i++) expect(new Set(landingsFor()).size).toBe(3);
	});

	it('uses every landing, in any order', () => {
		const firsts = new Set(Array.from({ length: 200 }, () => landingsFor()[0]));
		expect([...firsts].sort()).toEqual([...LANDINGS].sort());
	});

	it.each(LANDINGS)('starts all twelve tiles of a %s inside the timber', (how) => {
		for (let i = 0; i < 200; i++) {
			const drops = land(how);
			expect(drops).toHaveLength(12);
			for (const drop of drops) {
				expect(Object.values(drop).every(Number.isFinite)).toBe(true);
				// The middle of a tile; the walls turn back an edge that starts over them.
				expect(Math.abs(drop.x)).toBeLessThan(TRAY.halfWidth - 0.5);
				expect(Math.abs(drop.z - TRAY.z)).toBeLessThan(TRAY.halfLength - 0.5);
				expect(drop.y).toBeGreaterThan(0.35);
				expect(drop.at).toBeLessThan(1300);
			}
		}
	});

	it('never lands the same way twice', () => {
		for (const how of LANDINGS) expect(land(how)).not.toEqual(land(how));
	});

	it('stands six pairs evenly along the rack', () => {
		expect(rackX(0)).toBeCloseTo(-rackX(5));
		expect(rackX(1) - rackX(0)).toBeCloseTo(TRAY.rack.step);
	});
});
