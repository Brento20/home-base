import { describe, expect, it } from 'vitest';
import type { CatalogExercise } from '#lib/features/hevy/workout.js';
import { newBests, previousOf, sinceLabel, summarise } from './compare.js';
import type { LoggedWorkout } from './logged.js';

const set = (weightKg: number, reps: number, type = 'normal') => ({
	type,
	weightKg,
	reps,
	seconds: null,
	metres: null,
	rpe: null
});

const workout = (
	id: string,
	day: number,
	title: string,
	exercises: [string, [number, number][]][],
	routineId: string | null = null
): LoggedWorkout => ({
	id,
	routineId,
	title,
	startedAt: `2026-12-${String(day).padStart(2, '0')}T07:00:00Z`,
	endedAt: `2026-12-${String(day).padStart(2, '0')}T07:50:00Z`,
	exercises: exercises.map(([templateId, sets]) => ({
		templateId,
		title: templateId,
		sets: sets.map(([kg, reps]) => set(kg, reps))
	}))
});

const exercise = (id: string, muscle: string, others: string[] = []): CatalogExercise => ({
	id,
	title: id,
	kind: 'weight_reps' as CatalogExercise['kind'],
	muscle,
	others,
	equipment: 'barbell',
	custom: false
});
const catalog = new Map(
	[
		exercise('squat', 'quadriceps', ['glutes']),
		exercise('bench', 'chest', ['triceps']),
		exercise('row', 'upper_back', ['biceps'])
	].map((entry) => [entry.id, entry])
);

describe('then vs now', () => {
	const old = workout('w1', 1, 'Full body A', [
		['squat', [[95, 5]]],
		['bench', [[75, 6]]]
	]);
	const other = workout('w2', 3, 'Full body B', [['row', [[60, 8]]]]);
	const last = workout('w3', 7, 'Full body A', [
		['squat', [[97.5, 5]]],
		['bench', [[75, 6]]]
	]);
	const now = workout('w4', 14, 'Full body A', [
		[
			'squat',
			[
				[100, 5],
				[100, 5]
			]
		],
		['bench', [[75, 8]]],
		['row', [[65, 8]]]
	]);
	const all = [now, last, other, old];

	it('finds the last time it was the same workout', () => {
		expect(previousOf(now, all)?.id).toBe('w3');
		expect(previousOf(old, all)).toBeNull();
		// The same Hevy routine counts even if renamed; a different routine doesn't.
		const a = { ...now, routineId: 'r1', title: 'Legs' };
		expect(
			previousOf(a, [
				{ ...old, routineId: 'r1' },
				{ ...last, routineId: 'r2' }
			])?.id
		).toBe('w1');
		// "Workout" is too plain to match on.
		expect(previousOf({ ...now, title: 'Workout' }, [{ ...last, title: 'Workout' }])).toBeNull();
	});

	it('counts a best only when it beats everything before, and says by how much', () => {
		expect(newBests(now, all)).toMatchObject([
			{ templateId: 'squat', title: 'squat', label: '100 kg × 5', gain: '2.5 kg' },
			{ templateId: 'bench', title: 'bench', label: '75 kg × 8', gain: '2 reps' },
			{ templateId: 'row', title: 'row', label: '65 kg × 8', gain: '5 kg' }
		]);
		// The first time a lift is done isn't a best.
		expect(newBests(old, all)).toEqual([]);
	});

	it('sums it up against last time, by body group', () => {
		const summary = summarise(now, all, catalog);
		expect(summary.previous?.id).toBe('w3');
		expect(summary.volume).toEqual({ now: 100 * 5 * 2 + 75 * 8 + 65 * 8, then: 938 });
		expect(summary.minutes).toEqual({ now: 50, then: 50 });
		expect(summary.sets).toEqual({ now: 4, then: 2 });
		expect(summary.groups).toEqual([
			{ key: 'quads', label: 'Quads', sets: 2, change: 1 },
			{ key: 'chest', label: 'Chest', sets: 1, change: 0 },
			{ key: 'back', label: 'Back', sets: 1, change: 1 }
		]);
		expect(summary.load).toMatchObject({ quadriceps: 2, glutes: 1, chest: 1, triceps: 0.5 });
	});

	it('leaves the comparisons out the first time', () => {
		const summary = summarise(old, all, catalog);
		expect(summary.previous).toBeNull();
		expect(summary.volume.then).toBeNull();
		expect(summary.groups.every((group) => group.change === null)).toBe(true);
	});

	it('says how long ago in words', () => {
		expect(sinceLabel(0)).toBe('earlier today');
		expect(sinceLabel(1)).toBe('yesterday');
		expect(sinceLabel(5)).toBe('5 days ago');
		expect(sinceLabel(7)).toBe('a week ago');
		expect(sinceLabel(45)).toBe('2 months ago');
	});
});
