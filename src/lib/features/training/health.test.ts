import { describe, expect, it, vi } from 'vitest';

vi.mock('#lib/features/household/household.server.js', () => ({ myId: () => 'me' }));

const { checkHealthPost, heartFacts, readHealthPost, restingTrend, workoutHeart } =
	await import('./health.js');
const { createHealthKey, myHealth, postHealth, disconnectHealth } =
	await import('./health.server.js');

const locals = { supabase: null } as unknown as App.Locals;

describe('reading what the Shortcut sends', () => {
	it('takes Combine Text lines, the easiest thing to build in Shortcuts', () => {
		const samples = readHealthPost({
			heart_rate:
				'2026-12-15T18:01:00+11:00 | 112\n2026-12-15T18:02:00+11:00 | 131\n\nnonsense line',
			active_energy: '2026-12-15T18:01:00+11:00 | 41.84 | kJ',
			resting_heart_rate: '2026-12-15T06:00:00+11:00 | 58 | count/min'
		});
		expect(samples).toEqual([
			{ kind: 'heart_rate', at: '2026-12-15T18:01:00+11:00', value: 112 },
			{ kind: 'heart_rate', at: '2026-12-15T18:02:00+11:00', value: 131 },
			{ kind: 'resting_heart_rate', at: '2026-12-15T06:00:00+11:00', value: 58 },
			{ kind: 'active_energy', at: '2026-12-15T18:01:00+11:00', value: 10 }
		]);
	});

	it('takes lists too, and leaves out anything that can’t be right', () => {
		const samples = readHealthPost({
			heart_rate: [
				{ t: '2026-12-15T18:01:00+11:00', v: 900 },
				{ t: 'yesterday', v: 80 },
				{ t: '2026-12-15T18:03:00+11:00', v: '96' }
			],
			samples: [{ kind: 'blood_type', t: '2026-12-15T18:01:00+11:00', v: 1 }]
		});
		expect(samples).toEqual([{ kind: 'heart_rate', at: '2026-12-15T18:03:00+11:00', value: 96 }]);
		expect(readHealthPost('nope')).toEqual([]);
	});
});

describe('saying what didn’t fit, so the Shortcut can be fixed', () => {
	it('spots dates without a time, dates it can’t read, and missing bars', () => {
		expect(checkHealthPost({ heart_rate: '2026-12-16 | 72\n2026-12-16 | 70' }).note).toMatch(
			/no time of day \(like “2026-12-16”\)\. .*Include ISO 8601 Time/
		);
		expect(checkHealthPost({ heart_rate: '16 Dec 2026 at 1:44 am | 72' }).note).toMatch(
			/Couldn’t read the times \(like “16 Dec 2026 at 1:44 am”\)/
		);
		expect(checkHealthPost({ heart_rate: '2026-12-16T01:44:00+11:00 72' }).note).toMatch(
			/needs “ \| ”/
		);
	});

	it('says when nothing arrived, or Health gave nothing', () => {
		expect(checkHealthPost({ text: 'hi' }).note).toMatch(/Nothing came through \(it sent text\)/);
		expect(checkHealthPost({ heart_rate: '', resting_heart_rate: '' }).note).toMatch(
			/found no readings/
		);
		expect(checkHealthPost({ heart_rate: '2026-12-16T01:44:00+11:00 | 72' }).note).toBeNull();
	});

	it('takes Repeat Results sent straight, as a list of lines', () => {
		expect(
			readHealthPost({
				heart_rate: ['2026-12-16T01:44:00+11:00 | 72', '2026-12-16T01:45:00+11:00 | 74']
			})
		).toHaveLength(2);
	});
});

describe('what home base makes of it', () => {
	const at = (minute: number) => new Date(Date.UTC(2026, 11, 15, 7, minute)).toISOString();
	const samples = [
		{ kind: 'heart_rate' as const, at: at(0), value: 100 },
		{ kind: 'heart_rate' as const, at: at(0), value: 110 },
		{ kind: 'heart_rate' as const, at: at(10), value: 150 },
		{ kind: 'heart_rate' as const, at: at(90), value: 70 },
		{ kind: 'active_energy' as const, at: at(5), value: 40 },
		{ kind: 'active_energy' as const, at: at(20), value: 60 }
	];

	it('gives a workout its average, top, energy and a point a minute', () => {
		expect(workoutHeart(samples, at(0), at(30))).toEqual({
			average: 120,
			max: 150,
			energy: 100,
			line: [
				{ minute: 0, bpm: 105 },
				{ minute: 10, bpm: 150 }
			]
		});
		expect(workoutHeart(samples, at(40), at(50))).toBeNull();
	});

	it('shares an hour’s energy (as the Shortcut groups it) by how much of the hour the workout took', () => {
		const hour = (h: number) => new Date(Date.UTC(2026, 11, 15, h)).toISOString();
		const hourly = [
			{ kind: 'active_energy' as const, at: hour(6), value: 120 },
			{ kind: 'active_energy' as const, at: hour(7), value: 300 },
			{ kind: 'active_energy' as const, at: hour(8), value: 60 }
		];
		// 7:30 to 8:30: half of 7's 300 and half of 8's 60.
		expect(
			workoutHeart(
				hourly,
				new Date(Date.UTC(2026, 11, 15, 7, 30)).toISOString(),
				new Date(Date.UTC(2026, 11, 15, 8, 30)).toISOString()
			)?.energy
		).toBe(180);
	});

	it('trends resting heart rate, and tells Claude summaries only', () => {
		const now = Date.UTC(2026, 11, 15, 12);
		const day = (ago: number, value: number) => ({
			kind: 'resting_heart_rate' as const,
			at: new Date(now - ago * 86_400_000).toISOString(),
			value
		});
		const resting = [day(1, 62), day(3, 64), day(10, 56), day(20, 58)];
		expect(restingTrend(resting, now)).toEqual({ bpm: 63, change: 6 });
		const facts = heartFacts(
			[
				...resting,
				{ kind: 'heart_rate', at: new Date(now - 86_400_000).toISOString(), value: 130 }
			],
			[{ startedAt: new Date(now - 86_400_000 - 60_000).toISOString(), endedAt: null }],
			now
		);
		expect(facts).toEqual([
			'Resting heart rate 63 bpm this week (up 6 on the month before)',
			'Average heart rate in sessions over the last two weeks: 130 bpm'
		]);
	});
});

describe('the Shortcut’s key (sample mode)', () => {
	it('lets in the right key only, and forgets everything when asked', async () => {
		const key = await createHealthKey(locals);
		const reading = [{ kind: 'heart_rate' as const, at: new Date().toISOString(), value: 72 }];
		expect(await postHealth(locals, 'a-wrong-key-of-the-right-shape', reading)).toBeNull();
		expect(await postHealth(locals, key, reading)).toBe(1);
		expect(await myHealth(locals, new Date(Date.now() - 60_000).toISOString())).toHaveLength(1);
		// A new key stops the old one.
		const fresh = await createHealthKey(locals);
		expect(await postHealth(locals, key, reading)).toBeNull();
		expect(await postHealth(locals, fresh, reading)).toBe(1);
		await disconnectHealth(locals, { forget: true });
		expect(await postHealth(locals, fresh, reading)).toBeNull();
		expect(await myHealth(locals, new Date(0).toISOString())).toHaveLength(0);
	});
});
