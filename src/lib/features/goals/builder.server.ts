/**
 * "Say it roughly": turns what someone typed ("get fit I guess, I've got a baby") into a goal, one
 * small step and a first stop, filled into the form for them to change. Null when it can't.
 * Only the typed words are sent.
 */
import { askForJson } from '#lib/server/ai.js';
import { KEPT_MAX_CENTS, MILESTONE_MAX, POT_MAX_CENTS, STEP_MAX, TITLE_MAX } from './goal.js';
import { amountsIn } from './helpers.js';

export interface GoalDraft {
	title: string;
	step: string;
	times: number;
	milestone: string;
	/** What they said they want to save, when they gave a figure. */
	potCents: number | null;
	/** What a usual night costs them, when they said. */
	keptCents: number | null;
	/** Whether the money question is worth asking. */
	money: boolean;
}

const SYSTEM = `You help someone turn a rough New Year's resolution into one they can keep. Australian English, warm and plain.

- title: the goal in their words, tidied up, under 60 characters, sentence case, no full stop. Don't make it grander than they did.
- step: the smallest useful thing that moves it along, something they could do in 10 to 30 minutes on a bad day. Under 50 characters, starts with a verb, no full stop. One thing, not two.
- times: how many times a week, 1 to 7. Lean low: 2 or 3 for most things, never more than 5 unless they asked for it. Use what they say about their time.
- milestone: a modest first stop about three months in, something they'd be able to say yes or no to. Under 80 characters, no date in it.

Rules:
- Never set a target for weight, body size, calories or eating less. If that's what they typed, choose a step about moving, cooking or sleep, and a milestone about doing it.
- For quitting something, make the step a thing to do, not a thing to avoid.
- No medical, legal or investment advice. No promises, no pep talk.
- Drinking or going out less: the step is a good night in or a night off, never a number of drinks. No tone of judgement anywhere.
- Mental health: one ordinary kind thing (outside, rest, a friend). Never treatment, never advice about medicine.
- saving: the total they want to save up, in dollars, only if they typed a figure for it. Otherwise 0. Never suggest one.
- nightCost: what a usual night out or takeaway costs them, in dollars, only if they typed it. Otherwise 0.
- money: true if the goal is about saving, spending less, or something they'd usually pay for (nights out, drinks, takeaway).
- care: true only if their words suggest they might hurt themselves or are in danger. Then leave the rest empty.
- Use only what they said. Don't invent facts about them.`;

interface Answer {
	title: string;
	step: string;
	times: number;
	milestone: string;
	saving: number;
	nightCost: number;
	money: boolean;
	care: boolean;
}

/** 'care' when someone sounds like they need a person, not a goal. */
export async function draftGoal(text: string): Promise<GoalDraft | 'care' | null> {
	const answer = await askForJson<Answer>({
		system: SYSTEM,
		content: text,
		schema: {
			type: 'object',
			additionalProperties: false,
			required: ['title', 'step', 'times', 'milestone', 'saving', 'nightCost', 'money', 'care'],
			properties: {
				title: { type: 'string' },
				step: { type: 'string' },
				times: { type: 'integer' },
				milestone: { type: 'string' },
				saving: { type: 'number' },
				nightCost: { type: 'number' },
				money: { type: 'boolean' },
				care: { type: 'boolean' }
			}
		},
		maxTokens: 300,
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
	return {
		potCents,
		keptCents,
		money: Boolean(answer.money || potCents || keptCents),
		title: answer.title.trim().slice(0, TITLE_MAX),
		step: answer.step.trim().slice(0, STEP_MAX),
		times: Math.min(7, Math.max(1, Math.round(answer.times) || 2)),
		milestone: answer.milestone.trim().slice(0, MILESTONE_MAX)
	};
}
