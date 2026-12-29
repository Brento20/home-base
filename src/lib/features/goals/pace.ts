/**
 * How often, read from the goal's own words: "Read 24 books" is 24 in the year, "Visit Mum every
 * month" is one a month. It fills the answer in, to be changed; nothing here is a rule.
 */
import type { Per } from './goal.js';
import { themeOf } from './helpers.js';

const NUMBERS = [
	'one',
	'two',
	'three',
	'four',
	'five',
	'six',
	'seven',
	'eight',
	'nine',
	'ten',
	'eleven',
	'twelve'
];
const NUM = `\\d{1,3}|${NUMBERS.join('|')}`;

/** Things people count, and what one of them is. Never distances, money or weight. */
const THINGS: [string, string][] = [
	['books?|novels?', 'Finish a book'],
	['gigs?|concerts?', 'Go to a gig'],
	['shows?|plays', 'See a show'],
	['festivals?', 'Go to a festival'],
	['films?|movies?', 'Watch a film'],
	['hikes?', 'Go on a hike'],
	['bush ?walks?|walks?', 'Go for a walk'],
	['runs?', 'Go for a run'],
	['park ?runs?', 'Do a parkrun'],
	['races?', 'Do a race'],
	['swims?', 'Go for a swim'],
	['classes|class', 'Go to a class'],
	['trips?|holidays?', 'Go on a trip'],
	['countries|country', 'Visit a new country'],
	['museums?', 'Go to a museum'],
	['galler(?:y|ies)', 'Go to a gallery'],
	['recipes?', 'Try a new recipe'],
	['restaurants?', 'Try a new restaurant'],
	['albums?', 'Listen to an album'],
	['paintings?', 'Finish a painting'],
	['dates?|date nights?', 'Go on a date']
];

const SPAN = /\b(?:(a|per|each|every) (week|month)|(weekly|monthly))\b/;
const YEAR = /\b(?:(?:a|per|each|this|next|in|for|by the end of) )*(?:the year|year|20\d\d)\b/;
const TIMES = new RegExp(`\\b(?:(once|twice)|(${NUM}) times)\\b`);
const THING = new RegExp(
	`\\b(${NUM}) (?:(?:new|different|live|good|more) )*(${THINGS.map(([words]) => words).join('|')})\\b`
);

const numberOf = (word: string) =>
	word === 'once' ? 1 : word === 'twice' ? 2 : Number(word) || NUMBERS.indexOf(word) + 1;

/** The most that can be asked in each. */
export const TIMES_MAX: Record<Per, number> = { week: 7, month: 7, year: 366 };

export interface Pace {
	per: Per;
	times: number;
	/** What one of them is, or blank when it can't say. */
	step: string;
}

/** Null when the goal doesn't say, or when it's about doing less of something. */
export function paceIn(title: string): Pace | null {
	const words = title.toLowerCase().replace(/\s+/g, ' ').trim();
	if (themeOf({ title, step: '' }) === 'drinking') return null;
	if (
		/\b(less|fewer|only|no more|at most|stop|quit|sav(e|ing)|a day|every day|daily)\b/.test(words)
	)
		return null;

	const span = words.match(SPAN);
	const times = words.match(TIMES);
	const thing = words.match(THING);
	const said = thing?.[1] ?? times?.[1] ?? times?.[2];
	// "Take a week off" isn't a pace, and nor is "once" with nothing after it.
	if (span ? span[1] === 'a' && !said : !said || (times?.[1] && !YEAR.test(words))) return null;

	const per: Per = span ? ((span[2] ?? span[3].replace('ly', '')) as Per) : 'year';
	const count = said ? numberOf(said) : 1;
	if (!count || count > TIMES_MAX[per]) return null;

	const named = thing && THINGS.find(([names]) => new RegExp(`^(?:${names})$`).test(thing[2]));
	if (named) return { per, times: count, step: named[1] };
	// "Go camping four times" is "Go camping", four times.
	const rest = title
		.replace(/\s+/g, ' ')
		.replace(new RegExp(SPAN, 'i'), '')
		.replace(new RegExp(TIMES, 'i'), '')
		.replace(new RegExp(YEAR, 'i'), '')
		.replace(/\s+/g, ' ')
		.replace(/[\s,.]+$/, '')
		.trim();
	return { per, times: count, step: rest.length > 2 ? rest[0].toUpperCase() + rest.slice(1) : '' };
}
