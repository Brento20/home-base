/**
 * "Say it roughly": turns what someone typed ("get fit I guess, I've got a baby") into a goal, one
 * small step, filled into the form for them to change. Null when it can't.
 * Only the typed words are sent.
 */
import { askForJson } from '#lib/server/ai.js';
import {
	KEPT_MAX_CENTS,
	PART_MAX,
	PERS,
	POT_MAX_CENTS,
	STEP_MAX,
	TITLE_MAX,
	type Part,
	type Per
} from './goal.js';
import { amountsIn } from './helpers.js';
import { TIMES_MAX } from './pace.js';

export interface GoalDraft {
	title: string;
	step: string;
	times: number;
	per: Per;
	/** What they said they want to save, when they gave a figure. */
	potCents: number | null;
	/** What a usual night costs them, when they said. */
	keptCents: number | null;
	/** What it breaks down into, offered behind "Break it down". */
	parts: Part[];
}

const SYSTEM = `You help someone turn a rough New Year's resolution into one they can keep. Australian English, warm and plain.

- title: the goal in their words, tidied up with any typos fixed ("lear lead light" is learning leadlight, the stained glass craft), under 60 characters, sentence case, no full stop. Don't make it grander than they did.
- step: the smallest useful thing that moves it along, something they could do in 10 to 30 minutes on a bad day. Under 50 characters, starts with a verb, no full stop. One thing, not two. It has to be about their goal: for a craft it's making, sketching or learning the first technique, never exercise or general self-care unless that's the goal.
- per: what they're counting over. "week" for nearly everything. "month" or "year" only if that's what they said, or they gave a number of things to do in the year (24 books, 12 gigs): then the step is one of them ("Finish a book") and times is that number.
- times: how many times in that week, month or year. By the week it's 1 to 7. Lean low: 2 or 3 for most things, never more than 5 unless they asked for it. Use what they say about their time.

Rules:
- Never set a target for weight, body size, calories or eating less. If that's what they typed, choose a step about moving, cooking or sleep.
- For quitting something, make the step a thing to do, not a thing to avoid.
- No medical, legal or investment advice. No promises, no pep talk.
- Drinking or going out less: the step is a good night in or a night off, never a number of drinks. No tone of judgement anywhere.
- Mental health: one ordinary kind thing (outside, rest, a friend). Never treatment, never advice about medicine.
- parts: only for something they build up to and finish (learning a craft, starting a business, a trip): 3 to 5 stages in order, each a title under 40 characters and its own small weekly step, following the rules for step. The first is usually finding out more. Include saving for materials or gear if it plainly costs money. For a habit, drinking, or mental health, leave it empty.
- saving: the total they want to save up, in dollars, only if they typed a figure for it. Otherwise 0. Never suggest one.
- nightCost: what a usual night out or takeaway costs them, in dollars, only if they typed it. Otherwise 0.
- care: true only if their words suggest they might hurt themselves or are in danger. Then leave the rest empty.
- Use only what they said. Don't invent facts about them.`;

interface Answer {
	title: string;
	step: string;
	times: number;
	per?: Per;
	saving: number;
	nightCost: number;
	care: boolean;
	parts?: { title: string; step: string }[];
}

/** 'care' when someone sounds like they need a person, not a goal. */
export async function draftGoal(text: string): Promise<GoalDraft | 'care' | null> {
	const answer = await askForJson<Answer>({
		system: SYSTEM,
		content: text,
		schema: {
			type: 'object',
			additionalProperties: false,
			required: ['title', 'step', 'times', 'per', 'saving', 'nightCost', 'care', 'parts'],
			properties: {
				title: { type: 'string' },
				step: { type: 'string' },
				times: { type: 'integer' },
				per: { type: 'string', enum: PERS },
				saving: { type: 'number' },
				nightCost: { type: 'number' },
				care: { type: 'boolean' },
				parts: {
					type: 'array',
					items: {
						type: 'object',
						additionalProperties: false,
						required: ['title', 'step'],
						properties: { title: { type: 'string' }, step: { type: 'string' } }
					}
				}
			}
		},
		maxTokens: 600,
		timeoutMs: 15_000
	});
	if (answer?.care) return 'care';
	if (!answer?.title.trim() || !answer.step.trim()) return null;
	// Only a figure they typed themselves: the AI never gets to pick someone's savings.
	const typed = amountsIn(text);
	const said = (dollars: number, max: number) => {
		const cents = Math.round(dollars * 100);
		return cents >= 100 && cents <= max && typed.includes(cents) ? cents : null;
	};
	const potCents = said(answer.saving, POT_MAX_CENTS);
	const keptCents = said(answer.nightCost, KEPT_MAX_CENTS);
	const per = answer.per && PERS.includes(answer.per) ? answer.per : 'week';
	return {
		potCents,
		keptCents,
		parts: (answer.parts ?? [])
			.map((part) => ({
				title: part.title.trim().slice(0, PART_MAX),
				step: part.step.trim().slice(0, STEP_MAX),
				doneOn: null
			}))
			.filter((part) => part.title)
			.slice(0, 5),
		title: answer.title.trim().slice(0, TITLE_MAX),
		step: answer.step.trim().slice(0, STEP_MAX),
		per,
		times: Math.min(TIMES_MAX[per], Math.max(1, Math.round(answer.times) || 2))
	};
}
