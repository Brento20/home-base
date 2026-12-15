/**
 * A plan without the AI: a standard split for the person's days, filled from their own Hevy
 * exercises by name. What sample mode shows, and what's offered when Claude can't be reached,
 * so a program can always be made.
 */
import { choosable } from '#lib/features/hevy/builder.js';
import {
	cleanWorkout,
	type CatalogExercise,
	type WorkoutExercise
} from '#lib/features/hevy/workout.js';
import { splitFor, weeklySets, type Plan, type Session, type TrainingProfile } from './program.js';

/** Each slot: names to look for, best first (the first one in their list for their gear wins). */
const SLOTS: Record<string, string[]> = {
	squat: [
		'Squat (Barbell)',
		'Goblet Squat',
		'Leg Press (Machine)',
		'Squat (Dumbbell)',
		'Bodyweight Squat',
		'Squat'
	],
	hinge: [
		'Romanian Deadlift (Barbell)',
		'Romanian Deadlift (Dumbbell)',
		'Deadlift (Barbell)',
		'Hip Thrust (Barbell)',
		'Glute Bridge',
		'Romanian Deadlift'
	],
	push: ['Bench Press (Barbell)', 'Bench Press (Dumbbell)', 'Chest Press (Machine)', 'Push Up'],
	pull: [
		'Bent Over Row (Barbell)',
		'Dumbbell Row',
		'Seated Cable Row - V Grip (Cable)',
		'Seated Row (Machine)',
		'Inverted Row',
		'Bent Over Row'
	],
	press: [
		'Overhead Press (Barbell)',
		'Shoulder Press (Dumbbell)',
		'Seated Overhead Press (Dumbbell)',
		'Pike Pushup',
		'Overhead Press'
	],
	vpull: ['Lat Pulldown (Cable)', 'Pull Up', 'Chin Up', 'Pull Up (Assisted)', 'Lat Pulldown'],
	incline: ['Incline Bench Press (Dumbbell)', 'Incline Bench Press (Barbell)', 'Incline Push Ups'],
	single: ['Lunge (Dumbbell)', 'Bulgarian Split Squat', 'Lunge', 'Step Up'],
	quad: ['Leg Press (Machine)', 'Leg Extension (Machine)', 'Goblet Squat', 'Lunge (Dumbbell)'],
	ham: [
		'Seated Leg Curl (Machine)',
		'Lying Leg Curl (Machine)',
		'Romanian Deadlift (Dumbbell)',
		'Glute Bridge'
	],
	raise: ['Lateral Raise (Dumbbell)', 'Lateral Raise (Cable)', 'Lateral Raise'],
	curl: [
		'Bicep Curl (Dumbbell)',
		'Bicep Curl (Barbell)',
		'Bicep Curl (Cable)',
		'Hammer Curl (Dumbbell)'
	],
	tri: [
		'Triceps Pushdown',
		'Triceps Extension (Dumbbell)',
		'Skullcrusher (Dumbbell)',
		'Bench Dip',
		'Triceps Dip'
	],
	rear: ['Face Pull', 'Rear Delt Reverse Fly (Dumbbell)', 'Reverse Fly'],
	calf: ['Calf Raise (Machine)', 'Standing Calf Raise (Dumbbell)', 'Calf Raise'],
	core: ['Plank', 'Hanging Leg Raise', 'Crunch', 'Dead Bug']
};

const SPLITS: Record<string, { title: string; focus: string; slots: string[] }[]> = {
	full: [
		{
			title: 'Full body A',
			focus: 'Legs, chest, back',
			slots: ['squat', 'push', 'pull', 'ham', 'raise', 'core']
		},
		{
			title: 'Full body B',
			focus: 'Legs, shoulders, back',
			slots: ['hinge', 'press', 'vpull', 'single', 'curl', 'core']
		}
	],
	upperLower: [
		{
			title: 'Upper A',
			focus: 'Chest, back, shoulders',
			slots: ['push', 'pull', 'press', 'vpull', 'curl', 'tri']
		},
		{
			title: 'Lower A',
			focus: 'Quads, hamstrings, core',
			slots: ['squat', 'hinge', 'single', 'ham', 'calf', 'core']
		},
		{
			title: 'Upper B',
			focus: 'Back, chest, arms',
			slots: ['vpull', 'incline', 'pull', 'raise', 'rear', 'tri']
		},
		{
			title: 'Lower B',
			focus: 'Hamstrings, quads, core',
			slots: ['hinge', 'quad', 'single', 'ham', 'calf', 'core']
		}
	],
	ppl: [
		{
			title: 'Push',
			focus: 'Chest, shoulders, triceps',
			slots: ['push', 'press', 'incline', 'raise', 'tri']
		},
		{ title: 'Pull', focus: 'Back, biceps', slots: ['vpull', 'pull', 'rear', 'curl', 'core'] },
		{
			title: 'Legs',
			focus: 'Quads, hamstrings, calves',
			slots: ['squat', 'hinge', 'single', 'ham', 'calf']
		}
	]
};

function pick(slot: string, options: CatalogExercise[], used: Set<string>) {
	for (const name of SLOTS[slot] ?? []) {
		const wanted = name.toLowerCase();
		const found =
			options.find(
				(exercise) => exercise.title.toLowerCase() === wanted && !used.has(exercise.id)
			) ??
			options.find(
				(exercise) => exercise.title.toLowerCase().startsWith(wanted) && !used.has(exercise.id)
			);
		if (found) return found;
	}
	return null;
}

export function templatePlan(
	profile: TrainingProfile,
	catalog: CatalogExercise[]
): { title: string; weeks: number; plan: Plan } | null {
	const options = choosable(catalog, profile.kit);
	const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
	const days = profile.weekdays.length;
	const split = days <= 3 ? SPLITS.full : days === 4 ? SPLITS.upperLower : SPLITS.ppl;
	const perSession = Math.max(3, Math.min(6, Math.round(profile.minutes / 10)));
	const heavy = profile.goal === 'strength';
	const reps = {
		muscle: { main: [6, 10], rest: [8, 12], mainRest: 150, restRest: 75 },
		strength: { main: [4, 6], rest: [8, 12], mainRest: 180, restRest: 90 },
		fitness: { main: [10, 12], rest: [12, 15], mainRest: 60, restRest: 45 },
		health: { main: [8, 12], rest: [10, 15], mainRest: 90, restRest: 60 }
	}[profile.goal];
	const order = [1, 2, 3, 4, 5, 6, 0];
	const weekdays = [...profile.weekdays].sort((a, b) => order.indexOf(a) - order.indexOf(b));
	const sessions: Session[] = [];
	weekdays.forEach((weekday, index) => {
		const shape = split[index % split.length];
		const used = new Set<string>();
		const exercises: Partial<WorkoutExercise>[] = [];
		for (const slot of shape.slots) {
			if (exercises.length >= perSession) break;
			const found = pick(slot, options, used);
			if (!found) continue;
			used.add(found.id);
			const main = exercises.length < (heavy ? 2 : 1) && found.kind === 'weight_reps';
			const [low, high] = main ? reps.main : reps.rest;
			const timed = found.kind === 'duration';
			const working = {
				type: 'normal',
				repMin: timed ? null : low,
				repMax: timed ? null : high,
				seconds: timed ? 45 : null
			};
			exercises.push({
				templateId: found.id,
				restSeconds: main ? reps.mainRest : reps.restRest,
				notes: main ? 'RPE 7–8' : '',
				sets: [
					...(main ? [{ type: 'warmup', reps: 10 }] : []),
					working,
					working,
					working,
					...(main && heavy ? [working] : [])
				]
			} as Partial<WorkoutExercise>);
		}
		// Through the split again in the same week: "Full body C", "Push B", never the same name twice.
		const round = Math.floor(index / split.length);
		const title = !round
			? shape.title
			: / [AB]$/.test(shape.title)
				? `${shape.title.slice(0, -1)}${'ABCDEF'[index]}`
				: `${shape.title} B`;
		const workout = cleanWorkout({ title, notes: '', exercises }, byId);
		if (workout)
			sessions.push({
				key: 'ABCDEF'[sessions.length],
				title,
				weekday,
				focus: shape.focus,
				workout,
				routineId: null
			});
	});
	if (!sessions.length) return null;
	const sets = weeklySets({ sessions }, byId);
	const [first, second] = sets;
	const summary = first
		? `${first[0]} get${first[0].endsWith('s') ? '' : 's'} the most work, ${first[1]} hard sets a week${second ? `, then ${second[0].toLowerCase()} with ${second[1]}` : ''}. Everything else gets hit twice a week, so nothing’s left behind.`
		: undefined;
	return {
		title: `${split === SPLITS.full ? 'Full body' : split === SPLITS.ppl ? 'Push / pull / legs' : 'Upper / lower'} · Block 1`,
		weeks: profile.experience === 'new' || profile.experience === 'returning' ? 4 : 6,
		plan: {
			why: `A standard ${splitFor(days)} split, so every muscle gets worked about twice a week.`,
			summary,
			sessions,
			progress: {}
		}
	};
}
