/** Reading the goal form: setting one, and changing it later. */
import { parseMoney } from '#lib/features/expenses/money.js';
import { isValidDateISO, isValidTime } from '#lib/time.js';
import type { FieldErrors } from '#lib/types.js';
import {
	COUNTS,
	KEPT_MAX_CENTS,
	MILESTONE_MAX,
	PART_MAX,
	PARTS_MAX,
	POT_MAX_CENTS,
	STEP_MAX,
	STEPS_MAX,
	PERS,
	TITLE_MAX,
	TREAT_MAX,
	WHY_MAX,
	type Counts,
	type Goal,
	type Per
} from './goal.js';
import { TIMES_MAX } from './pace.js';

export type GoalInput = Pick<
	Goal,
	| 'title'
	| 'why'
	| 'step'
	| 'moreSteps'
	| 'times'
	| 'per'
	| 'counts'
	| 'weekdays'
	| 'remindAt'
	| 'milestone'
	| 'treat'
	| 'potCents'
	| 'keptCents'
	| 'parts'
	| 'shared'
>;
export type GoalField =
	'title' | 'why' | 'step' | 'times' | 'remindAt' | 'milestone' | 'treat' | 'pot' | 'kept';

export const EMPTY_GOAL: GoalInput = {
	title: '',
	why: '',
	step: '',
	moreSteps: [],
	times: 2,
	per: 'week',
	counts: 'taps',
	weekdays: [],
	remindAt: null,
	milestone: '',
	treat: '',
	potCents: null,
	keptCents: null,
	parts: [],
	shared: false
};

/** The steps, first one first: blanks and doubles left out. */
function stepsIn(form: FormData): string[] {
	const [first, ...others] = [...form.getAll('step'), ...form.getAll('moreSteps')].map((value) =>
		String(value).trim()
	);
	// The first says when it's too long; the boxes stop the rest.
	const steps = [first ?? '', ...others.map((step) => step.slice(0, STEP_MAX))].filter(Boolean);
	return [...new Set(steps)].slice(0, STEPS_MAX);
}

/** The parts, in order. Blank ones are how you'd delete one without JavaScript. */
function partsIn(form: FormData): Goal['parts'] {
	const [titles, steps, dates, more] = ['part', 'partStep', 'partDone', 'partMore'].map((name) =>
		form.getAll(name).map((value) => String(value).trim())
	);
	return titles
		.map((title, at) => ({
			title: title.slice(0, PART_MAX),
			step: (steps[at] ?? '').slice(0, STEP_MAX),
			...(more[at] && {
				more: more[at]
					.split('\n')
					.map((step) => step.trim().slice(0, STEP_MAX))
					.filter(Boolean)
					.slice(0, STEPS_MAX - 1)
			}),
			doneOn: isValidDateISO(dates[at] ?? '') ? dates[at] : null
		}))
		.filter((part) => part.title)
		.slice(0, PARTS_MAX);
}

export function parseGoalForm(form: FormData) {
	const text = (name: string) => String(form.get(name) ?? '').trim();
	const counts = text('counts') as Counts;
	const said = text('per') as Per;
	const per = PERS.includes(said) ? said : 'week';
	const [step = '', ...moreSteps] = stepsIn(form);
	const input: GoalInput = {
		title: text('title'),
		why: text('why'),
		step,
		moreSteps,
		times: Number(text('times')),
		per,
		counts: COUNTS.includes(counts) ? counts : 'taps',
		weekdays: [...new Set(form.getAll('weekdays').map(Number))]
			.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
			.sort(),
		remindAt: text('remindAt') || null,
		milestone: text('milestone'),
		treat: text('treat'),
		potCents: text('pot') ? parseMoney(text('pot')) : null,
		keptCents: text('kept') ? parseMoney(text('kept')) : null,
		parts: partsIn(form),
		shared: form.getAll('shared').includes('on')
	};

	const errors: FieldErrors<GoalField> = {};
	const long = (max: number) => `Keep it under ${max} characters.`;
	if (!input.title) errors.title = 'What’s the goal?';
	else if (input.title.length > TITLE_MAX) errors.title = long(TITLE_MAX);
	if (input.why.length > WHY_MAX) errors.why = long(WHY_MAX);
	if (!input.step) errors.step = 'Give it one small step.';
	else if (input.step.length > STEP_MAX) errors.step = long(STEP_MAX);
	if (!Number.isInteger(input.times) || input.times < 1 || input.times > TIMES_MAX[per])
		errors.times =
			per === 'year' ? `Pick a number up to ${TIMES_MAX.year}.` : `Pick how many times a ${per}.`;
	if (input.remindAt && !isValidTime(input.remindAt))
		errors.remindAt = 'That time doesn’t look right.';
	if (input.milestone.length > MILESTONE_MAX) errors.milestone = long(MILESTONE_MAX);

	if (input.treat.length > TREAT_MAX) errors.treat = long(TREAT_MAX);
	const amount = (field: 'pot' | 'kept', cents: number | null, max: number) => {
		if (text(field) && (cents === null || cents < 100 || cents > max))
			errors[field] = 'That amount doesn’t look right.';
	};
	amount('pot', input.potCents, POT_MAX_CENTS);
	amount('kept', input.keptCents, KEPT_MAX_CENTS);

	return { input, errors, valid: Object.keys(errors).length === 0 };
}
