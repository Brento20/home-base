/**
 * The workout builder's thinking, kept apart from the AI call so it can be tested: what it's told
 * (the person's exercises, what they've trained lately, what they asked for), and how its answer
 * becomes a workout (checked against their exercise list, with starting weights from their own
 * last sets, never guessed).
 */
import {
	cleanWorkout,
	measures,
	type CatalogExercise,
	type Workout,
	type WorkoutSet
} from './workout.js';
import type { HevyWorkout, HistorySet } from './hevy.server.js';

export const TIMES = [30, 45, 60, 75] as const;
export const KITS = {
	gym: 'Full gym',
	dumbbells: 'Dumbbells',
	home: 'Home',
	bodyweight: 'Bodyweight'
} as const;
export const GOALS = {
	muscle: 'Build muscle',
	strength: 'Get stronger',
	fitness: 'Fitness'
} as const;
export type Kit = keyof typeof KITS;
export type Goal = keyof typeof GOALS;

export interface BuildAsk {
	/** "Push day", "legs, go easy on the knees": what they typed. */
	text: string;
	minutes: number;
	kit: Kit;
	goal: Goal;
	/** Anything sore or to avoid. */
	avoid: string;
	/** Look at their Hevy history: what's been trained lately, and their weights. */
	useHistory: boolean;
}

/** What each kit of gear allows, by Hevy's equipment names. */
const KIT_EQUIPMENT: Record<Kit, string[] | null> = {
	gym: null,
	dumbbells: ['dumbbell', 'none'],
	home: ['dumbbell', 'kettlebell', 'resistance_band', 'none', 'suspension'],
	bodyweight: ['none']
};

/** The exercises the builder may choose from: the person's own list, cut to their gear. */
export function choosable(catalog: CatalogExercise[], kit: Kit): CatalogExercise[] {
	const allowed = KIT_EQUIPMENT[kit];
	return allowed ? catalog.filter((exercise) => allowed.includes(exercise.equipment)) : catalog;
}

/** One line an exercise: "D04AC939 | Squat (Barbell) | quadriceps, glutes | barbell". */
export const catalogLines = (exercises: CatalogExercise[]) =>
	exercises
		.map(
			(exercise) =>
				`${exercise.id} | ${exercise.title} | ${[exercise.muscle, ...exercise.others].join(', ')} | ${exercise.equipment}`
		)
		.join('\n');

/**
 * What they've trained lately, newest first: "Mon 14 Dec: Push day (chest, shoulders, triceps)".
 * Only the last two weeks matter for what to train today.
 */
export function recentTraining(
	workouts: HevyWorkout[],
	catalog: ReadonlyMap<string, CatalogExercise>,
	now: Date,
	timeZone: string
): string[] {
	const since = now.getTime() - 14 * 24 * 60 * 60 * 1000;
	return workouts
		.filter((workout) => Date.parse(workout.start) >= since)
		.slice(0, 8)
		.map((workout) => {
			const muscles = [
				...new Set(
					workout.exercises.flatMap((exercise) => {
						const known = catalog.get(exercise.templateId);
						return known ? [known.muscle] : [];
					})
				)
			].map((muscle) => muscle.replaceAll('_', ' '));
			const day = new Date(workout.start)
				.toLocaleDateString('en-AU', {
					weekday: 'short',
					day: 'numeric',
					month: 'short',
					timeZone
				})
				.replace(',', '');
			return `${day}: ${workout.title || 'Workout'}${muscles.length ? ` (${muscles.join(', ')})` : ''}`;
		});
}

/** What the AI is asked to answer with. */
export interface BuildAnswer {
	title: string;
	notes: string;
	exercises: {
		templateId: string;
		warmupSets: number;
		sets: number;
		repMin: number;
		repMax: number;
		seconds: number;
		restSeconds: number;
		notes: string;
	}[];
}

export const BUILD_SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: ['title', 'notes', 'exercises'],
	properties: {
		title: { type: 'string' },
		notes: { type: 'string' },
		exercises: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: [
					'templateId',
					'warmupSets',
					'sets',
					'repMin',
					'repMax',
					'seconds',
					'restSeconds',
					'notes'
				],
				properties: {
					templateId: { type: 'string' },
					warmupSets: { type: 'integer' },
					sets: { type: 'integer' },
					repMin: { type: 'integer' },
					repMax: { type: 'integer' },
					seconds: { type: 'integer' },
					restSeconds: { type: 'integer' },
					notes: { type: 'string' }
				}
			}
		}
	}
} as const;

export function buildPrompt(ask: BuildAsk, recent: string[]) {
	return `You plan one gym session for one person, using only exercises from their own Hevy exercise list. Australian English, plain and friendly.

Rules:
- Pick exercises only from the list, by their id (the first column). Never make one up.
- About ${ask.minutes} minutes, counting rest: usually ${Math.max(3, Math.round(ask.minutes / 10))}–${Math.max(4, Math.round(ask.minutes / 8))} exercises. Big compound lifts first, smaller ones after.
- Goal: ${GOALS[ask.goal]}. ${
		ask.goal === 'strength'
			? 'Mostly 4–6 reps on the main lifts, 2–3 minutes rest.'
			: ask.goal === 'muscle'
				? 'Mostly 8–12 reps, 60–120 seconds rest.'
				: 'Mostly 12–15 reps or timed work, short rests (30–60 seconds).'
	}
- sets: working sets (2–5). warmupSets: 0–2, only before the first heavy lift or two.
- repMin and repMax: the rep range (the same number for a fixed target). For timed exercises (planks, carries, cardio) set both to 0 and give seconds; otherwise seconds is 0.
- restSeconds: rest after each set of that exercise.
- notes per exercise: a short cue only when useful (form, tempo, which side), else "".
- title: short and specific, like "Push day" or "Legs and core". notes: one line for the session, or "".
${ask.avoid ? `- They said to avoid or go easy on: ${ask.avoid}. Leave out exercises that load it.\n` : ''}${
		recent.length
			? `- Their last two weeks, newest first. Don't hit a muscle trained hard in the last 48 hours unless they ask for it:\n${recent.map((line) => `  ${line}`).join('\n')}\n`
			: ''
	}`;
}

/** The person's request and exercise list, as the AI reads it. */
export const buildContent = (ask: BuildAsk, exercises: CatalogExercise[]) =>
	`What they want: ${ask.text || 'a good all-round session'}.

Their exercises (id | name | muscles | equipment):
${catalogLines(exercises)}`;

/** Weights go up in plates' steps: 2.5 kg for bars and machines, 2 kg a dumbbell. */
const stepFor = (equipment: string) =>
	equipment === 'dumbbell' || equipment === 'kettlebell' ? 2 : 2.5;

/**
 * Where to start, from the person's last session of this exercise: their heaviest working set.
 * If they reached the top of today's range with it, a step heavier; otherwise the same. Null
 * when they've no weighted history with it: they set it themselves in Hevy.
 */
export function startingWeight(
	history: HistorySet[],
	known: CatalogExercise,
	repMax: number | null
): number | null {
	const working = history.filter(
		(set) => set.type !== 'warmup' && set.weightKg !== null && set.weightKg > 0
	);
	if (!working.length) return null;
	const lastWorkout = working.reduce((latest, set) =>
		set.at > latest.at ? set : latest
	).workoutId;
	const last = working.filter((set) => set.workoutId === lastWorkout);
	const top = last.reduce((best, set) => ((set.weightKg ?? 0) > (best.weightKg ?? 0) ? set : best));
	const weight = top.weightKg!;
	if (repMax !== null && top.reps !== null && top.reps >= repMax)
		return Math.round((weight + stepFor(known.equipment)) * 4) / 4;
	return weight;
}

/**
 * The AI's answer as a workout: only exercises from the list, numbers kept sensible, warm-up
 * sets at about half weight. `weights` is each exercise's starting weight, where history has one.
 */
export function draftFromAnswer(
	answer: BuildAnswer | null,
	catalog: ReadonlyMap<string, CatalogExercise>,
	weights: ReadonlyMap<string, number | null> = new Map()
): Workout | null {
	if (!answer) return null;
	const seen = new Set<string>();
	const exercises = answer.exercises.flatMap((exercise) => {
		const known = catalog.get(exercise.templateId);
		if (!known || seen.has(known.id)) return [];
		seen.add(known.id);
		const has = measures(known.kind);
		let repMin = Math.max(1, Math.min(50, exercise.repMin || 0));
		let repMax = Math.max(1, Math.min(50, exercise.repMax || 0));
		if (repMin > repMax) [repMin, repMax] = [repMax, repMin];
		const seconds = Math.max(10, Math.min(3600, exercise.seconds || 45));
		const weight = has.weight ? (weights.get(known.id) ?? null) : null;
		const working: WorkoutSet = {
			type: 'normal',
			weightKg: weight,
			reps: has.reps && repMin === repMax ? repMin : null,
			repMin: has.reps && repMin !== repMax ? repMin : null,
			repMax: has.reps && repMin !== repMax ? repMax : null,
			seconds: has.seconds ? seconds : null,
			metres: null
		};
		const warmup: WorkoutSet = {
			...working,
			type: 'warmup',
			weightKg: weight !== null ? Math.round((weight * 0.5) / 2.5) * 2.5 || null : null,
			reps: has.reps ? Math.min(10, repMax) : null,
			repMin: null,
			repMax: null
		};
		const warmups = has.weight ? Math.max(0, Math.min(2, exercise.warmupSets)) : 0;
		const count = Math.max(1, Math.min(6, exercise.sets));
		return [
			{
				templateId: known.id,
				title: known.title,
				kind: known.kind,
				restSeconds: Math.max(15, Math.min(300, Math.round(exercise.restSeconds / 15) * 15)),
				notes: exercise.notes,
				sets: [
					...Array.from({ length: warmups }, () => ({ ...warmup })),
					...Array.from({ length: count }, () => ({ ...working }))
				]
			}
		];
	});
	if (exercises.length < 2) return null;
	return cleanWorkout(
		{ title: answer.title || 'Workout', notes: answer.notes, exercises },
		catalog
	);
}
