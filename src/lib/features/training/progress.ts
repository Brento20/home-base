/**
 * Progressive overload, worked out the same way every time (no AI): after a session is logged,
 * each lift goes up, holds or eases, and the routine's targets in Hevy follow.
 *
 * Double progression: a lift has a rep range (8–12) at a weight. When every working set reaches
 * the top of the range, the weight goes up a step (2.5 kg, or 2 kg for dumbbells and kettlebells)
 * and reps start again from the bottom. Short of that it holds. Three sessions in a row without
 * beating the lift's best (by estimated one-rep max) and it eases back 10% to build up again.
 * Bodyweight reps and timed holds progress by a rep or five seconds instead.
 */
import {
	measures,
	type CatalogExercise,
	type Workout,
	type WorkoutExercise
} from '#lib/features/hevy/workout.js';
import { bestSet, working, type LoggedWorkout } from './logged.js';
import type { LiftProgress } from './program.js';

export type Outcome = 'up' | 'hold' | 'ease' | 'skipped';

export interface LiftResult {
	templateId: string;
	title: string;
	outcome: Outcome;
	/** Next time's target, in a line: "77.5 kg × 6–8". */
	next: string;
	/** A new best set this session: "80 kg × 6". */
	best: string | null;
}

export interface Review {
	lifts: LiftResult[];
	/** Counts, for a one-line summary. */
	up: number;
	held: number;
	eased: number;
	bests: number;
}

/** Plates' steps: 2.5 kg for bars and machines, 2 kg a dumbbell or kettlebell. */
export const stepFor = (equipment: string | undefined) =>
	equipment === 'dumbbell' || equipment === 'kettlebell' ? 2 : 2.5;

const roundTo = (kg: number, step: number) => Math.max(step, Math.round(kg / step) * step);

const STALLS_TO_EASE = 3;

function target(exercise: WorkoutExercise) {
	const sets = exercise.sets.filter((set) => set.type !== 'warmup');
	const first = sets[0];
	return {
		count: sets.length,
		weight: first?.weightKg ?? null,
		low: first ? (first.repMin ?? first.reps) : null,
		high: first ? (first.repMax ?? first.reps) : null,
		seconds: first?.seconds ?? null
	};
}

const repsLabel = (low: number | null, high: number | null) =>
	low !== null && high !== null && low !== high ? `${low}–${high}` : `${high ?? low ?? ''}`;

/** The line for a lift's targets: "77.5 kg × 6–8", "12 reps", "50 s". */
export function targetLine(exercise: WorkoutExercise): string {
	const { weight, low, high, seconds } = target(exercise);
	const has = measures(exercise.kind);
	if (has.reps && weight !== null) return `${weight} kg × ${repsLabel(low, high)}`;
	if (has.reps) return `${repsLabel(low, high)} reps`;
	if (has.seconds && seconds !== null) return `${seconds} s`;
	return '';
}

/** A lift with new working targets; warm-ups follow at about half the weight. */
function retarget(
	exercise: WorkoutExercise,
	change: {
		weight?: number | null;
		low?: number | null;
		high?: number | null;
		seconds?: number | null;
	}
): WorkoutExercise {
	return {
		...exercise,
		sets: exercise.sets.map((set) => {
			if (set.type === 'warmup')
				return change.weight !== undefined && change.weight !== null
					? { ...set, weightKg: Math.max(0, Math.round((change.weight * 0.5) / 2.5) * 2.5) || null }
					: set;
			const low = change.low !== undefined ? change.low : (set.repMin ?? set.reps);
			const high = change.high !== undefined ? change.high : (set.repMax ?? set.reps);
			const range = low !== null && high !== null && low !== high;
			return {
				...set,
				weightKg: change.weight !== undefined ? change.weight : set.weightKg,
				reps: range ? null : (high ?? low),
				repMin: range ? low : null,
				repMax: range ? high : null,
				seconds: change.seconds !== undefined ? change.seconds : set.seconds
			};
		})
	};
}

/**
 * Reads a logged session against the session it was meant to be: each lift's result, the next
 * targets, and the lifts' progress (stalls and bests) carried forward.
 */
export function assess(
	planned: Workout,
	logged: LoggedWorkout,
	progress: Record<string, LiftProgress>,
	catalog: ReadonlyMap<string, CatalogExercise>
): { next: Workout; review: Review; progress: Record<string, LiftProgress> } {
	const carried = structuredClone(progress);
	const lifts: LiftResult[] = [];
	const exercises = planned.exercises.map((exercise) => {
		const done = logged.exercises.find((entry) => entry.templateId === exercise.templateId);
		const record = (carried[exercise.templateId] ??= { stalls: 0, best: null, bestSet: null });
		if (!done || !working(done.sets).length) {
			lifts.push({
				templateId: exercise.templateId,
				title: exercise.title,
				outcome: 'skipped',
				next: targetLine(exercise),
				best: null
			});
			return exercise;
		}
		const sets = working(done.sets);
		const goal = target(exercise);
		const has = measures(exercise.kind);
		const best = bestSet(done.sets);
		const newBest = best !== null && (record.best === null || best.max > record.best);
		if (newBest) {
			record.best = best.max;
			record.bestSet = best.label;
		}

		let outcome: Outcome = 'hold';
		let next = exercise;
		if (has.reps && has.weight) {
			const step = stepFor(catalog.get(exercise.templateId)?.equipment);
			const top = Math.max(0, ...sets.map((set) => set.weightKg ?? 0));
			const weight = goal.weight ?? (top || null);
			const high = goal.high ?? 10;
			const atWeight = sets.filter(
				(set) => weight === null || (set.weightKg ?? 0) >= weight - 0.01
			);
			const topped =
				atWeight.length >= Math.max(1, goal.count) &&
				atWeight.every((set) => (set.reps ?? 0) >= high);
			if (topped && weight !== null) {
				outcome = 'up';
				next = retarget(exercise, { weight: Math.round((weight + step) * 4) / 4 });
			} else if (weight === null && top) {
				// No weight was set: start from what they lifted.
				next = retarget(exercise, { weight: top });
			}
			record.stalls = outcome === 'up' || newBest ? 0 : record.stalls + 1;
			if (outcome !== 'up' && record.stalls >= STALLS_TO_EASE && weight !== null) {
				outcome = 'ease';
				next = retarget(exercise, { weight: roundTo(weight * 0.9, step) });
				record.stalls = 0;
			}
		} else if (has.reps) {
			const high = goal.high ?? 10;
			if (sets.length >= goal.count && sets.every((set) => (set.reps ?? 0) >= high) && high < 30) {
				outcome = 'up';
				next = retarget(exercise, {
					low: goal.low !== null && goal.low !== high ? goal.low + 1 : high + 1,
					high: high + 1
				});
			}
			record.stalls = outcome === 'up' ? 0 : record.stalls + 1;
		} else if (has.seconds && goal.seconds !== null) {
			if (
				sets.length >= goal.count &&
				sets.every((set) => (set.seconds ?? 0) >= goal.seconds!) &&
				goal.seconds < 300
			) {
				outcome = 'up';
				next = retarget(exercise, { seconds: goal.seconds + 5 });
			}
			record.stalls = outcome === 'up' ? 0 : record.stalls + 1;
		}

		lifts.push({
			templateId: exercise.templateId,
			title: exercise.title,
			outcome,
			next: targetLine(next),
			best: newBest ? best!.label : null
		});
		return next;
	});

	const count = (outcome: Outcome) => lifts.filter((lift) => lift.outcome === outcome).length;
	return {
		next: { ...planned, exercises },
		progress: carried,
		review: {
			lifts,
			up: count('up'),
			held: count('hold'),
			eased: count('ease'),
			bests: lifts.filter((lift) => lift.best).length
		}
	};
}

/** A lighter week: half the working sets (rounded up) and 10% less weight. Targets aren't changed. */
export function lighter(workout: Workout, catalog: ReadonlyMap<string, CatalogExercise>): Workout {
	return {
		...workout,
		title: `${workout.title} (lighter week)`,
		exercises: workout.exercises.map((exercise) => {
			const step = stepFor(catalog.get(exercise.templateId)?.equipment);
			const warmups = exercise.sets.filter((set) => set.type === 'warmup');
			const sets = exercise.sets.filter((set) => set.type !== 'warmup');
			return {
				...exercise,
				sets: [...warmups.slice(0, 1), ...sets.slice(0, Math.ceil(sets.length / 2))].map((set) =>
					set.weightKg !== null ? { ...set, weightKg: roundTo(set.weightKg * 0.9, step) } : set
				)
			};
		})
	};
}

/** "2 lifts up, 1 new best": a review in a few words. */
export function reviewLine(review: Review): string {
	const parts = [
		review.up && `${review.up} up`,
		review.eased && `${review.eased} eased`,
		review.bests && `${review.bests} new best${review.bests === 1 ? '' : 's'}`
	].filter(Boolean);
	return parts.length ? parts.join(' · ') : 'Holding steady';
}
