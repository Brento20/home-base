/**
 * Keeping track of a goal, for anyone who wants to get into the detail: one number of their own
 * ("Km without stopping") or how it feels, marked whenever they like. Optional, private even when
 * the goal's shared, and never a verdict: it says what changed, not whether that's good. It has no
 * say in ticks or weeks. Nothing here ever suggests counting weight, food or drinks.
 */
import { isValidDateISO } from '#lib/time.js';
import type { Goal, Mark, Measure } from './goal.js';
import { isBeing, kindOf, type Kind } from './hints.js';
import { paceIn } from './pace.js';
import { monthName } from './words.js';

export const WHAT_MAX = 60;
export const MARK_NOTE_MAX = 200;
export const MARK_MAX = 1_000_000;

/** How it feels, 1 to 5. */
export const FEELINGS = ['Rough', 'Meh', 'OK', 'Good', 'Great'];
export const FEELS = 'How it’s going';
const CLOSE = 'How close I am, out of 10';

const NUMBERS: Partial<Record<Kind, string[]>> = {
	move: ['Km without stopping', 'Minutes without stopping'],
	read: ['Books finished'],
	write: ['Pages written'],
	craft: ['Pieces finished'],
	cook: ['Dinners I know by heart'],
	study: ['Tasks handed in'],
	work: ['Customers'],
	job: ['Applications sent'],
	spend: ['What I owe'],
	sleep: ['Hours of sleep'],
	screen: ['Hours a day on my phone'],
	garden: ['Things growing'],
	tidy: ['Spots cleared'],
	share: ['Things shared']
};
/** Better asked how they feel: a number would be pressure, or the wrong thing to watch. */
const FELT: Kind[] = [
	'mind',
	'drinking',
	'quit',
	'eat',
	'baby',
	'body',
	'people',
	'kids',
	'partner',
	'dating',
	'balance',
	'ease'
];

/** Where to start: which kind suits, and numbers worth counting. */
export function measuresFor(title: string): { kind: Measure['kind']; numbers: string[] } {
	const kind = kindOf(title);
	const felt = isBeing(title) || (kind !== null && FELT.includes(kind));
	if (felt) return { kind: 'feeling', numbers: [] };
	// "Read 24 books" is counted already.
	const counted = paceIn(title)?.per === 'year';
	return { kind: 'number', numbers: [...(counted || !kind ? [] : (NUMBERS[kind] ?? [])), CLOSE] };
}

/** "1,200", "5.5". Null for blank or anything that isn't one. */
export function parseMark(text: string, kind: Measure['kind']): number | null {
	const plain = text.trim().replaceAll(',', '');
	if (!/^\d+(\.\d+)?$/.test(plain)) return null;
	const value = Math.round(Number(plain) * 100) / 100;
	if (kind === 'feeling') return FEELINGS[value - 1] ? value : null;
	return value <= MARK_MAX ? value : null;
}

export interface MeasureErrors {
	what?: string;
	value?: string;
	to?: string;
	on?: string;
}
const NOT_A_NUMBER = 'That number doesn’t look right.';

export function parseMeasure(form: FormData) {
	const text = (name: string) => String(form.get(name) ?? '').trim();
	const kind = text('kind') === 'feeling' ? 'feeling' : 'number';
	const measure: Measure = {
		kind,
		what: (text('what') || (kind === 'feeling' ? FEELS : '')).slice(0, WHAT_MAX),
		to: kind === 'number' ? parseMark(text('to'), kind) : null
	};
	const errors: MeasureErrors = {};
	if (!measure.what) errors.what = 'What are you keeping track of?';
	if (kind === 'number' && text('to') && measure.to === null) errors.to = NOT_A_NUMBER;
	return { measure, errors };
}

/** A mark from a form: `today` unless they picked an earlier day. */
export function parseMarkForm(form: FormData, kind: Measure['kind'], today: string) {
	const text = (name: string) => String(form.get(name) ?? '').trim();
	const value = parseMark(text('value'), kind);
	const on = text('on') || today;
	const errors: MeasureErrors = {};
	if (value === null) errors.value = kind === 'feeling' ? 'Pick one.' : NOT_A_NUMBER;
	if (!isValidDateISO(on) || on > today) errors.on = 'Pick today or an earlier day.';
	return { mark: { value: value ?? 0, on, note: text('note').slice(0, MARK_NOTE_MAX) }, errors };
}

/** A copy an older version left on the phone has none. Oldest first. */
export const marksOf = (goal: { marks?: Mark[] }) =>
	[...(goal.marks ?? [])].sort((a, b) => a.on.localeCompare(b.on));

export const showMark = (measure: Pick<Measure, 'kind'>, value: number) =>
	measure.kind === 'feeling' ? FEELINGS[value - 1] : value.toLocaleString('en-AU');

/** What's changed since the first, with no opinion on it: up can be good or bad. */
export function changeLine(measure: Measure, marks: Mark[]): string {
	const first = marks[0];
	const last = marks.at(-1);
	if (!first || !last) return 'Nothing marked yet';
	if (marks.length === 1) return 'Your starting point';
	const since = `since ${monthName(first.on)}`;
	if (first.value === last.value) return `Same as when you started`;
	if (measure.kind === 'feeling')
		return `From ${FEELINGS[first.value - 1]} to ${FEELINGS[last.value - 1]} ${since}`;
	const by = Math.round(Math.abs(last.value - first.value) * 100) / 100;
	return `${last.value > first.value ? 'Up' : 'Down'} ${showMark(measure, by)} ${since}`;
}

/** At, or past, where they were heading, whichever way that was. */
export function arrived(measure: Measure, marks: Mark[]): boolean {
	const first = marks[0];
	const last = marks.at(-1);
	if (measure.to === null || !first || !last || marks.length < 2) return false;
	return first.value <= measure.to ? last.value >= measure.to : last.value <= measure.to;
}

/** For the look back: where it was going into a month, and coming out of it. */
export function monthChange(goal: Goal, month: string): string | null {
	if (!goal.measure) return null;
	const marks = marksOf(goal);
	const within = marks.filter((mark) => mark.on.slice(0, 7) === month.slice(0, 7));
	const last = within.at(-1);
	const first = marks.filter((mark) => mark.on < month).at(-1) ?? within[0];
	if (!last || !first) return null;
	const show = (mark: Mark) => showMark(goal.measure!, mark.value);
	return first.value === last.value
		? `${goal.measure.what}: ${show(last)}.`
		: `${goal.measure.what}: from ${show(first)} to ${show(last)}.`;
}
