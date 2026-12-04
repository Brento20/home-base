import { describe, expect, it } from 'vitest';
import {
	advanceWaves,
	lightAt,
	makeWaves,
	median,
	paceAfter,
	packWaves,
	packRipples,
	paceUp,
	framesPerDraw,
	rippleStrength,
	smallerScale,
	toPool
} from './pool-light.js';

describe('the pool light’s waves', () => {
	it('are the same ten every time, from long swells to short chop', () => {
		const waves = makeWaves();
		expect(waves).toHaveLength(10);
		expect(makeWaves()).toEqual(waves);
		const lengths = waves.map((wave) => Math.hypot(wave.kx, wave.ky));
		expect(lengths[0]).toBeCloseTo(14, 6);
		expect(lengths[9]).toBeCloseTo(48, 6);
		for (let i = 1; i < 10; i++) expect(lengths[i]).toBeGreaterThan(lengths[i - 1]);
		// Shorter waves are smaller (amplitude falls with k²) and quicker (speed grows with √k).
		expect(waves[9].amp).toBeLessThan(waves[0].amp);
		for (const wave of waves) {
			expect(wave.phase).toBeGreaterThanOrEqual(0);
			expect(wave.phase).toBeLessThan(Math.PI * 2);
		}
	});

	it('follow the seeded recipe exactly', () => {
		let seed = 11;
		const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
		const angle = 0.4 + (rnd() - 0.5) * 2.4;
		const amp = (0.42 / 196) * (0.7 + rnd() * 0.6);
		const speed = 0.32 * Math.sqrt(14) * (0.8 + rnd() * 0.4);
		const phase = rnd() * Math.PI * 2;
		const [first] = makeWaves();
		expect(first.kx).toBeCloseTo(Math.cos(angle) * 14, 12);
		expect(first.ky).toBeCloseTo(Math.sin(angle) * 14, 12);
		expect(first.amp).toBeCloseTo(amp, 12);
		expect(first.speed).toBeCloseTo(speed, 12);
		expect(first.phase).toBeCloseTo(phase, 12);
	});

	it('keep their phases wrapped however long it runs', () => {
		const waves = makeWaves();
		for (let i = 0; i < 100_000; i++) advanceWaves(waves, 1 / 60);
		for (const wave of waves) {
			expect(wave.phase).toBeGreaterThanOrEqual(0);
			expect(wave.phase).toBeLessThan(Math.PI * 2);
		}
	});

	it('swell with a shake when packed for the shader', () => {
		const waves = makeWaves();
		const calm = packWaves(waves, 0);
		const shaken = packWaves(waves, 1);
		expect(calm).toHaveLength(40);
		expect(calm[2]).toBeCloseTo(waves[0].amp, 6);
		expect(shaken[2]).toBeCloseTo(waves[0].amp * 2.2, 6);
		expect(shaken[3]).toBeCloseTo(waves[0].phase, 6);
	});
});

describe('the pool light’s ripples', () => {
	it('swell in rather than appear at full strength, and a drag’s fade faster', () => {
		const tap = { x: 0, y: 0, born: 0, strength: 1, fade: 0 };
		const trail = { ...tap, strength: 0.45, fade: 1.5 };
		expect(rippleStrength(tap, 0)).toBe(0);
		expect(rippleStrength(tap, 0.06)).toBeCloseTo(0.5, 6);
		expect(rippleStrength(tap, 0.12)).toBe(1);
		expect(rippleStrength(tap, 2)).toBe(1);
		expect(rippleStrength(trail, 1)).toBeCloseTo(0.45 * Math.exp(-1.5), 6);
	});

	it('pack in place for the shader, zeroed once faded or empty, with nothing new made', () => {
		const into = new Float32Array(24).fill(9);
		const ripples = [
			{ x: 0.2, y: 0.3, born: 1, strength: 0.6, fade: 0 },
			null,
			{ x: 0.5, y: 0.5, born: 0, strength: 1, fade: 0 }
		];
		const out = packRipples(ripples, 3, 4, into);
		// (Full strength by then: they swell in over the first eighth of a second.)
		expect(out).toBe(into);
		expect(Array.from(out.slice(0, 4))).toEqual([0.2, 0.3, 2, 0.6].map(Math.fround));
		expect(Array.from(out.slice(4, 8))).toEqual([0, 0, 0, 0]);
		expect(out[10]).toBe(3);
		packRipples(ripples, 5, 4, into);
		expect(Array.from(out.slice(8, 12))).toEqual([0, 0, 0, 0]);
	});

	it('start where the finger is, in the shader’s space (y up, x across the aspect)', () => {
		expect(toPool(0, 0, 400, 800)).toEqual({ x: 0, y: 1 });
		expect(toPool(400, 800, 400, 800)).toEqual({ x: 0.5, y: 0 });
		expect(toPool(200, 400, 400, 800)).toEqual({ x: 0.25, y: 0.5 });
	});
});

describe('the pool light’s safety net', () => {
	it('steps the draw size down 0.5, 0.35, 0.25, then gives up', () => {
		expect(smallerScale(0.5)).toBe(0.35);
		expect(smallerScale(0.35)).toBe(0.25);
		expect(smallerScale(0.25)).toBeNull();
	});

	it('climbs back the way it came down: the size first, then 60 a second', () => {
		expect(paceUp({ scale: 0.25, fps: 30 })).toEqual({ scale: 0.35, fps: 30 });
		expect(paceUp({ scale: 0.35, fps: 60 })).toEqual({ scale: 0.5, fps: 60 });
		expect(paceUp({ scale: 0.5, fps: 30 })).toEqual({ scale: 0.5, fps: 60 });
		expect(paceUp({ scale: 0.5, fps: 60 })).toBeNull();
	});

	it('draws every so many display frames, evenly, whatever the screen', () => {
		expect(framesPerDraw(60, 16.7)).toBe(1);
		expect(framesPerDraw(30, 16.7)).toBe(2);
		expect(framesPerDraw(30, 15.2)).toBe(2);
		expect(framesPerDraw(60, 8.33)).toBe(2);
		expect(framesPerDraw(30, 8.33)).toBe(4);
		// A phone already holding animation at 30 draws every frame it gets.
		expect(framesPerDraw(60, 33.3)).toBe(1);
	});

	it('drops to an even 30 when the phone holds animation there, not to a still frame', () => {
		// Low Power Mode or a warm phone: frames every 33 ms. Same size, half the frames.
		expect(paceAfter({ scale: 0.5, fps: 60 }, 33.4)).toEqual({ scale: 0.5, fps: 30 });
		expect(paceAfter({ scale: 0.5, fps: 30 }, 33.4)).toEqual({ scale: 0.5, fps: 30 });
		expect(paceAfter({ scale: 0.5, fps: 60 }, 16.7)).toEqual({ scale: 0.5, fps: 60 });
	});

	it('draws smaller when the drawing itself is slow, and rests only past the smallest at 30', () => {
		expect(paceAfter({ scale: 0.5, fps: 60 }, 55)).toEqual({ scale: 0.35, fps: 60 });
		expect(paceAfter({ scale: 0.25, fps: 60 }, 55)).toEqual({ scale: 0.25, fps: 30 });
		expect(paceAfter({ scale: 0.35, fps: 30 }, 60)).toEqual({ scale: 0.25, fps: 30 });
		expect(paceAfter({ scale: 0.25, fps: 30 }, 44)).toEqual({ scale: 0.25, fps: 30 });
		expect(paceAfter({ scale: 0.25, fps: 30 }, 60)).toBe('rest');
	});

	it('judges the pace by the median gap, so one hitch doesn’t count', () => {
		expect(median([16, 17, 16, 200, 17])).toBe(17);
		expect(median([30, 28, 33, 16])).toBe(29);
		expect(median([])).toBe(0);
	});
});

describe('the pool light through the day', () => {
	it('is night before dawn and after dusk, plain day at midday', () => {
		expect(lightAt(2)).toEqual({ night: 1, gold: 0 });
		expect(lightAt(23.5)).toEqual({ night: 1, gold: 0 });
		expect(lightAt(13)).toEqual({ night: 0, gold: 0 });
	});

	it('glows golden 7 to 9 in the morning and 5 to 7 in the evening', () => {
		for (const hour of [7.3, 8, 17.75, 18.5, 19]) {
			expect(lightAt(hour).gold, `at ${hour}`).toBeCloseTo(1, 5);
			expect(lightAt(hour).night, `at ${hour}`).toBe(0);
		}
		expect(lightAt(9).gold).toBe(0);
		expect(lightAt(16.9).gold).toBe(0);
	});

	it('changes slowly: no jump of more than a few percent in any minute', () => {
		for (let minute = 0; minute < 24 * 60; minute++) {
			const a = lightAt(minute / 60);
			const b = lightAt((minute + 1) / 60);
			expect(Math.abs(b.night - a.night), `night at ${minute}`).toBeLessThan(0.03);
			expect(Math.abs(b.gold - a.gold), `gold at ${minute}`).toBeLessThan(0.04);
		}
	});

	it('goes from night through a golden dawn to day, and back through a golden dusk', () => {
		expect(lightAt(6.5).night).toBeGreaterThan(0);
		expect(lightAt(6.5).night).toBeLessThan(1);
		expect(lightAt(19.5).night).toBeGreaterThan(0);
		expect(lightAt(19.5).gold).toBeGreaterThan(0);
	});
});
