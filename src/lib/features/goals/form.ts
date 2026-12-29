/** Reading the goal form: setting one, and changing it later. */
import { isValidTime } from '#lib/time.js';
import type { FieldErrors } from '#lib/types.js';
import {
	COUNTS,
	MILESTONE_MAX,
	STEP_MAX,
	TITLE_MAX,
	WHY_MAX,
	type Counts,
	type Goal
} from './goal.js';

export type GoalInput = Pick<
	Goal,
	'title' | 'why' | 'step' | 'times' | 'counts' | 'weekdays' | 'remindAt' | 'milestone' | 'shared'
>;
type GoalField = 'title' | 'why' | 'step' | 'times' | 'remindAt' | 'milestone';

export const EMPTY_GOAL: GoalInput = {
	title: '',
	why: '',
	step: '',
	times: 2,
	counts: 'taps',
	weekdays: [],
	remindAt: null,
	milestone: '',
	shared: false
};

export function parseGoalForm(form: FormData) {
	const text = (name: string) => String(form.get(name) ?? '').trim();
	const counts = text('counts') as Counts;
	const input: GoalInput = {
		title: text('title'),
		why: text('why'),
		step: text('step'),
		times: Number(text('times')),
		counts: COUNTS.includes(counts) ? counts : 'taps',
		weekdays: [...new Set(form.getAll('weekdays').map(Number))]
			.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
			.sort(),
		remindAt: text('remindAt') || null,
		milestone: text('milestone'),
		shared: form.getAll('shared').includes('on')
	};

	const errors: FieldErrors<GoalField> = {};
	const long = (max: number) => `Keep it under ${max} characters.`;
	if (!input.title) errors.title = 'What’s the goal?';
	else if (input.title.length > TITLE_MAX) errors.title = long(TITLE_MAX);
	if (input.why.length > WHY_MAX) errors.why = long(WHY_MAX);
	if (!input.step) errors.step = 'Give it one small step.';
	else if (input.step.length > STEP_MAX) errors.step = long(STEP_MAX);
	if (!Number.isInteger(input.times) || input.times < 1 || input.times > 7)
		errors.times = 'Pick how many times a week.';
	if (input.remindAt && !isValidTime(input.remindAt))
		errors.remindAt = 'That time doesn’t look right.';
	if (input.milestone.length > MILESTONE_MAX) errors.milestone = long(MILESTONE_MAX);

	return { input, errors, valid: Object.keys(errors).length === 0 };
}
