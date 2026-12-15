/**
 * Planning a block with Claude: what it's told (the rules of a good program, the person's profile
 * and their Hevy exercises), and how its answer becomes sessions, checked the same way any
 * workout is (only exercises from their list, sensible numbers). Starting weights come from their
 * own logged sets afterwards, never from the AI.
 */
import {
	choosable,
	catalogLines,
	draftFromAnswer,
	type BuildAnswer
} from '#lib/features/hevy/builder.js';
import type { CatalogExercise } from '#lib/features/hevy/workout.js';
import {
	DAY_NAME,
	EXPERIENCE,
	GOALS,
	splitFor,
	type Plan,
	type Session,
	type TrainingProfile
} from './program.js';

export interface PlanAnswer {
	title: string;
	why: string;
	summary: string;
	weeks: number;
	sessions: {
		weekday: number;
		title: string;
		focus: string;
		exercises: (BuildAnswer['exercises'][number] & { rpe: number })[];
	}[];
}

const exerciseSchema = {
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
		'rpe',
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
		rpe: { type: 'integer' },
		notes: { type: 'string' }
	}
} as const;

export const PLAN_SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: ['title', 'why', 'summary', 'weeks', 'sessions'],
	properties: {
		title: { type: 'string' },
		why: { type: 'string' },
		summary: { type: 'string' },
		weeks: { type: 'integer' },
		sessions: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['weekday', 'title', 'focus', 'exercises'],
				properties: {
					weekday: { type: 'integer' },
					title: { type: 'string' },
					focus: { type: 'string' },
					exercises: { type: 'array', items: exerciseSchema }
				}
			}
		}
	}
} as const;

const REPS: Record<TrainingProfile['goal'], string> = {
	muscle: 'Main lifts 6–10 reps, accessories 8–15. Rest 2–3 min on compounds, 60–90 s otherwise.',
	strength:
		'Main lifts 3–6 reps (rest 3 min), then accessories 6–12 (rest 90 s). One or two main lifts a session.',
	fitness:
		'Mostly 10–20 reps or timed work, rest 30–60 s, with one conditioning finisher (rower, bike, carries) a session where the gear allows.',
	health:
		'Mostly 8–15 reps at a comfortable effort, rest 60–90 s, full-body movement every session.'
};

export function planPrompt(
	profile: TrainingProfile,
	recentMuscles: string[],
	body: string[] = [],
	again: { change?: string; before?: string } = {}
) {
	const days = profile.weekdays.map((day) => `${DAY_NAME[day]} (${day})`).join(', ');
	const newish = profile.experience === 'new' || profile.experience === 'returning';
	return `You are a careful strength coach planning a training block for one person, using only exercises from their own Hevy exercise list. Australian English, plain words. You sound like a mate who's good at the gym: warm, straight-talking, a little cheeky, never preachy.

The person
- Goal: ${GOALS[profile.goal].label}. ${REPS[profile.goal]}
- Experience: ${EXPERIENCE[profile.experience].label} (${EXPERIENCE[profile.experience].line}).
- Trains on: ${days}. One session for each of those days, with that day's number as weekday.
- About ${profile.minutes} minutes a session, counting rest and warm-ups.
${profile.avoid ? `- Avoid or go easy on: ${profile.avoid}. Leave out exercises that load it.\n` : ''}${
		recentMuscles.length ? `- Lately they've trained: ${recentMuscles.join(', ')}.\n` : ''
	}${
		body.length
			? `- Their body and heart numbers (for composition and recovery only): ${body.join('; ')}. Use them to judge emphasis, such as a little more conditioning, or a gentler start when resting heart rate is up, and to read the goal sensibly. Never comment on their body, weight or shape, and never mention diet.\n`
			: ''
	}${
		again.change || again.before
			? `- This is a second go.${again.before ? ` The last plan was:\n${again.before}\n` : ''}${again.change ? `  They asked: "${again.change}". Make that change, keep the rest of what worked.\n` : '  Make it a fresh take, with a different mix of exercises where it makes sense.\n'}`
			: ''
	}
How to build it
- Split: ${splitFor(profile.weekdays.length)}. Train each main muscle about twice a week.
- Weekly hard sets per main muscle (chest, back, shoulders, arms, legs): ${newish ? 'about 8–12 to start' : 'about 10–18'}. Spread across the week; no more than about 8 for one muscle in one session.
- Cover every movement pattern across the week: squat, hinge, horizontal push, horizontal pull, vertical push, vertical pull, single-leg, core. Keep pulling at least equal to pushing.
- In each session, the big compound lifts first, smaller exercises after. ${Math.max(
		4,
		Math.min(8, Math.round(profile.minutes / 9))
	)} exercises or fewer a session.
- rpe: the target effort for working sets, 6–9 (${newish ? 'mostly 7, as they settle in' : 'mostly 7–8; 9 only on the last set of small exercises'}).
- warmupSets: 1–2 for the first heavy lift of a session, otherwise 0. Bodyweight and timed exercises: 0.
- repMin and repMax: the working rep range. For timed exercises set both to 0 and give seconds; otherwise seconds is 0.
- restSeconds: rest after each set of that exercise.
- notes: a short form cue only when it helps, else "".
- Keep exercises the same across the block so progress shows, and prefer ones that progress well with load (barbell, dumbbell, machine, cable) over novelty.
- weeks: ${newish ? '4' : '5 or 6'}.
- Session title: short, like "Upper A", "Lower B", "Push", "Full body A". focus: the muscles in a few words, like "Chest, back, shoulders".
- title: the block's name, like "Upper / lower · Block 1". why: one sentence (under 20 words) on why it's built this way, for them.
- summary: two short sentences (under 35 words together) speaking to them: which muscles get the most work and how that serves their goal${profile.avoid ? ', and how it works around what they asked to go easy on' : ''}. Warm and specific, no hype, no emoji.`;
}

export const planContent = (exercises: CatalogExercise[]) =>
	`Their exercises (id | name | muscles | equipment):\n${catalogLines(exercises)}`;

/** The exercises the planner may use: their list, cut to their gear (or all of it, if that's very few). */
export function planOptions(catalog: CatalogExercise[], profile: TrainingProfile) {
	const options = choosable(catalog, profile.kit);
	return options.length >= 12 ? options : catalog;
}

/**
 * Claude's plan as sessions on the person's days: each day once, in week order, each session
 * checked like any workout, with the target effort in the exercise's note ("RPE 8 · Pause on the
 * chest"), where Hevy shows it. Null when it doesn't add up to a session for every day.
 */
export function draftPlan(
	answer: PlanAnswer | null,
	profile: TrainingProfile,
	catalog: ReadonlyMap<string, CatalogExercise>,
	weights: ReadonlyMap<string, number | null> = new Map()
): { title: string; weeks: number; plan: Plan } | null {
	if (!answer?.sessions?.length) return null;
	const days = [...profile.weekdays];
	// Each of their days once: the AI's own day if it's one of theirs and free, else the next free one.
	const taken = new Set<number>();
	const sessions: Session[] = [];
	const keys = 'ABCDEF';
	for (const proposed of answer.sessions.slice(0, days.length)) {
		const weekday =
			days.includes(proposed.weekday) && !taken.has(proposed.weekday)
				? proposed.weekday
				: days.find((day) => !taken.has(day));
		if (weekday === undefined) break;
		const workout = draftFromAnswer(
			{
				title: proposed.title,
				notes: '',
				exercises: proposed.exercises.map((exercise) => ({
					...exercise,
					notes: [
						exercise.rpe >= 5 && exercise.rpe <= 10 ? `RPE ${exercise.rpe}` : '',
						exercise.notes.trim()
					]
						.filter(Boolean)
						.join(' · ')
				}))
			},
			catalog,
			weights
		);
		if (!workout) continue;
		taken.add(weekday);
		sessions.push({
			key: keys[sessions.length],
			title: workout.title.slice(0, 40),
			weekday,
			focus: proposed.focus.trim().slice(0, 60),
			workout,
			routineId: null
		});
	}
	if (sessions.length < Math.min(days.length, answer.sessions.length) || !sessions.length)
		return null;
	const order = [1, 2, 3, 4, 5, 6, 0];
	sessions.sort((a, b) => order.indexOf(a.weekday) - order.indexOf(b.weekday));
	return {
		title: answer.title.trim().slice(0, 80) || 'Training block',
		weeks: Math.max(3, Math.min(8, Math.round(answer.weeks) || 4)),
		plan: {
			why: answer.why.trim().slice(0, 200),
			summary: answer.summary?.trim().slice(0, 300) || undefined,
			sessions,
			progress: {}
		}
	};
}
