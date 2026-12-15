/**
 * A training program: the person's profile (what they train for), and a block of sessions, each a
 * Hevy routine on a set weekday, with the targets that move as they get stronger.
 */
import type { CatalogExercise, Workout } from '#lib/features/hevy/workout.js';

export const GOALS = {
	muscle: { label: 'Build muscle', line: 'Mostly 6–12 reps' },
	strength: { label: 'Get stronger', line: 'Heavy, 3–6 reps on the big lifts' },
	fitness: { label: 'Fitness', line: 'Higher reps, short rests, some cardio' },
	health: { label: 'Stay healthy', line: 'A bit of everything, nothing extreme' }
} as const;
export type Goal = keyof typeof GOALS;

export const KITS = {
	gym: 'Full gym',
	dumbbells: 'Dumbbells',
	home: 'Home gym',
	bodyweight: 'Bodyweight'
} as const;
export type Kit = keyof typeof KITS;

export const EXPERIENCE = {
	new: { label: 'New to it', line: 'Under 6 months of lifting' },
	returning: { label: 'Coming back', line: 'Lifted before, had a break' },
	regular: { label: 'Regular', line: 'Training steadily for a while' },
	experienced: { label: 'Experienced', line: 'Years in, knows the lifts' }
} as const;
export type Experience = keyof typeof EXPERIENCE;

export const MINUTES = [30, 45, 60, 75, 90] as const;

/** Training days: 0 Sunday … 6 Saturday, shown Monday first. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
export const DAY_NAME = [
	'Sunday',
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday'
] as const;

export interface TrainingProfile {
	goal: Goal;
	weekdays: number[];
	minutes: number;
	kit: Kit;
	experience: Experience;
	avoid: string;
	/** For body composition, with their measurements (only if they gave it). */
	heightCm: number | null;
	/** Whether Claude may see their body measurements when planning. */
	useBody: boolean;
}

export interface Session {
	/** "A", "B"…: stable within a block. */
	key: string;
	title: string;
	weekday: number;
	/** The muscles it's for, in a few words: "Chest, shoulders, triceps". */
	focus: string;
	/** Today's targets: what goes to Hevy. */
	workout: Workout;
	/** The Hevy routine it is, once the block has started. */
	routineId: string | null;
}

/** A lift's record within the block, by exercise. */
export interface LiftProgress {
	/** Sessions in a row without beating the last one. */
	stalls: number;
	/** The best set so far (estimated one-rep max, kg), and its weight × reps. */
	best: number | null;
	bestSet: string | null;
}

export interface Plan {
	/** Why it's built this way, in a line. */
	why: string;
	/** What the block works, for them, in a sentence or two (under the body map). */
	summary?: string;
	/** Claude planned it (else the standard split): the summary says "Written by AI". */
	byAi?: boolean;
	sessions: Session[];
	progress: Record<string, LiftProgress>;
}

export interface Block {
	id: string;
	title: string;
	status: 'draft' | 'active' | 'done';
	startsOn: string | null;
	weeks: number;
	plan: Plan;
	hevyFolderId: number | null;
	deloadUntil: string | null;
	note: CheckIn | null;
}

/** The latest check-in: a line, and the one thing it suggests (if anything). */
export interface CheckIn {
	text: string;
	at: string;
	suggest: 'deload' | 'next-block' | null;
	/** Written by Claude (labelled so), rather than the plain line. */
	byAi?: boolean;
}

export function cleanProfile(form: FormData): TrainingProfile | null {
	const goal = String(form.get('goal') ?? '');
	const kit = String(form.get('kit') ?? '');
	const experience = String(form.get('experience') ?? '');
	const minutes = Number(form.get('minutes'));
	const weekdays = [
		...new Set(
			form
				.getAll('weekdays')
				.map(Number)
				.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
		)
	].sort((a, b) => a - b);
	if (!(goal in GOALS) || !(kit in KITS) || !(experience in EXPERIENCE)) return null;
	if (!(MINUTES as readonly number[]).includes(minutes)) return null;
	if (weekdays.length < 1 || weekdays.length > 6) return null;
	const height = Number(form.get('heightCm'));
	return {
		heightCm: Number.isInteger(height) && height >= 100 && height <= 250 ? height : null,
		useBody: !form.has('useBody') || form.getAll('useBody').includes('on'),
		goal: goal as Goal,
		kit: kit as Kit,
		experience: experience as Experience,
		minutes,
		weekdays,
		avoid: String(form.get('avoid') ?? '')
			.trim()
			.slice(0, 200)
	};
}

/** Which split suits the days: full body up to 3, upper/lower for 4, push/pull/legs for 5–6. */
export function splitFor(days: number): string {
	if (days <= 3) return 'full body each session';
	if (days === 4) return 'upper / lower, twice a week';
	return 'push / pull / legs';
}

/** The session on a date, by its weekday. */
export const sessionOn = (plan: Plan, weekday: number) =>
	plan.sessions.find((session) => session.weekday === weekday) ?? null;

/** The next training day after (not including) a weekday, and how many days away. */
export function nextSession(
	plan: Plan,
	weekday: number
): { session: Session; inDays: number } | null {
	for (let ahead = 1; ahead <= 7; ahead++) {
		const session = sessionOn(plan, (weekday + ahead) % 7);
		if (session) return { session, inDays: ahead };
	}
	return null;
}

/** Hard sets a week for each main muscle, counting working sets of each exercise's main muscle. */
export function weeklySets(
	plan: Pick<Plan, 'sessions'>,
	catalog: ReadonlyMap<string, CatalogExercise>
): [string, number][] {
	const sets = new Map<string, number>();
	for (const session of plan.sessions)
		for (const exercise of session.workout.exercises) {
			const muscle = MUSCLE_GROUP[catalog.get(exercise.templateId)?.muscle ?? ''];
			if (!muscle) continue;
			const working = exercise.sets.filter((set) => set.type !== 'warmup').length;
			sets.set(muscle, (sets.get(muscle) ?? 0) + working);
		}
	return [...sets].sort((a, b) => b[1] - a[1]);
}

/** Hevy's muscle names folded into the groups people think in. */
export const MUSCLE_GROUP: Record<string, string> = {
	chest: 'Chest',
	shoulders: 'Shoulders',
	triceps: 'Arms',
	biceps: 'Arms',
	forearms: 'Arms',
	lats: 'Back',
	upper_back: 'Back',
	lower_back: 'Back',
	traps: 'Back',
	quadriceps: 'Legs',
	hamstrings: 'Legs',
	glutes: 'Legs',
	calves: 'Legs',
	adductors: 'Legs',
	abductors: 'Legs',
	abdominals: 'Core'
};

/** A Hevy muscle as people say it: "upper_back" → "Upper back", "quadriceps" → "Quads". */
export function muscleName(muscle: string) {
	if (muscle === 'quadriceps') return 'Quads';
	if (muscle === 'abdominals') return 'Core';
	const words = muscle.replace(/_/g, ' ');
	return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The block's week (1-based) on a date, or 0 before it starts. */
export function weekOf(block: Pick<Block, 'startsOn'>, today: string): number {
	if (!block.startsOn) return 0;
	const days = Math.floor((Date.parse(today) - Date.parse(block.startsOn)) / 86_400_000);
	return days < 0 ? 0 : Math.floor(days / 7) + 1;
}

/** What the Training tile on Today shows (trainingToday). */
export interface TrainingToday {
	set: boolean;
	session: { key: string; title: string; minutes: number; exercises: number } | null;
	next: { title: string; day: string; inDays: number } | null;
	doneToday: boolean;
	lighter: boolean;
	/** This week so far: sessions logged, of how many planned. */
	week?: { done: number; of: number };
	/** Tasks just ticked off because the session was logged in Hevy (so Today reloads them). */
	ticked?: number;
}

/**
 * How much each muscle is worked in a week, by Hevy's muscle names: working sets, with an
 * exercise's other muscles counting half. For the body map.
 */
export function muscleLoad(
	sessions: Pick<Session, 'workout'>[],
	catalog: ReadonlyMap<string, CatalogExercise>
): Record<string, number> {
	const load: Record<string, number> = {};
	for (const session of sessions)
		for (const exercise of session.workout.exercises) {
			const known = catalog.get(exercise.templateId);
			if (!known) continue;
			const sets = exercise.sets.filter((set) => set.type !== 'warmup').length;
			load[known.muscle] = (load[known.muscle] ?? 0) + sets;
			for (const other of known.others) load[other] = (load[other] ?? 0) + sets / 2;
		}
	return load;
}
