/**
 * "Say it roughly": turns what someone typed ("get fit I guess, I've got a baby") into a goal, one
 * small step and a first stop, filled into the form for them to change. Null when it can't.
 * Only the typed words are sent.
 */
import { askForJson } from '#lib/server/ai.js';
import { MILESTONE_MAX, STEP_MAX, TITLE_MAX } from './goal.js';

export interface GoalDraft {
	title: string;
	step: string;
	times: number;
	milestone: string;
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
- Use only what they said. Don't invent facts about them.`;

export async function draftGoal(text: string): Promise<GoalDraft | null> {
	const answer = await askForJson<GoalDraft>({
		system: SYSTEM,
		content: text,
		schema: {
			type: 'object',
			additionalProperties: false,
			required: ['title', 'step', 'times', 'milestone'],
			properties: {
				title: { type: 'string' },
				step: { type: 'string' },
				times: { type: 'integer' },
				milestone: { type: 'string' }
			}
		},
		maxTokens: 300,
		timeoutMs: 15_000
	});
	if (!answer?.title.trim() || !answer.step.trim()) return null;
	return {
		title: answer.title.trim().slice(0, TITLE_MAX),
		step: answer.step.trim().slice(0, STEP_MAX),
		times: Math.min(7, Math.max(1, Math.round(answer.times) || 2)),
		milestone: answer.milestone.trim().slice(0, MILESTONE_MAX)
	};
}
