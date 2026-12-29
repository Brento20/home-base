/**
 * Breaking a big goal down: a few parts in order (research, save for materials, design, make),
 * each with a small step of its own. The goal's weekly step follows the part they're on, so Today
 * asks for the right thing. No dates and no score: parts are done when they say so, in any order.
 */
import type { Goal, Part } from './goal.js';
import { isBeing, kindOf, ownStep, type Kind } from './hints.js';
import { paceIn } from './pace.js';

const part = ([title, step]: [string, string]): Part => ({ title, step, doneOn: null });

const PARTS: Record<Kind, [string, string][]> = {
	craft: [
		['Do some research', 'Watch one how-to'],
		['Save up for materials', 'Put some money away'],
		['Design something small', 'Sketch one idea'],
		['Make it', 'Spend 20 minutes making']
	],
	learn: [
		['Find a good way to learn it', 'Look at one class or course'],
		['Get the basics down', 'Practise for 15 minutes'],
		['Try something harder', 'Try one new thing'],
		['Show someone', 'Practise what I’ll show']
	],
	work: [
		['Talk to people who’ve done it', 'Message one person'],
		['Work out the numbers', 'Spend 30 minutes on the numbers'],
		['Make a first version', 'Spend 30 minutes on it'],
		['Get a first yes', 'Show it to one person']
	],
	save: [
		['Work out what it’ll cost', 'Price up one thing'],
		['Find some money to put away', 'Look at one bill'],
		['Fill the pot', 'Put some money away']
	],
	move: [
		['Find something I like', 'Try one thing'],
		['Make it a habit', 'Move for 20 minutes'],
		['Go a bit further', 'Do a little more than last time']
	],
	cook: [
		['Pick four dinners', 'Save one recipe'],
		['Learn them one at a time', 'Cook dinner'],
		['Cook for someone', 'Cook dinner']
	],
	read: [
		['Make a list', 'Pick one book'],
		['Make it a habit', 'Read ten pages'],
		['Finish the list', 'Read ten pages']
	],
	write: [
		['Work out the idea', 'Jot down one idea'],
		['Write a rough first go', 'Write for 15 minutes'],
		['Make it better', 'Fix up one page'],
		['Show someone', 'Pick someone to read it']
	],
	job: [
		['Work out what I want', 'Look at what’s out there'],
		['Get my resume ready', 'Spend 20 minutes on my resume'],
		['Talk to people', 'Message one person'],
		['Put my hand up', 'Spend 30 minutes on one application']
	],
	spend: [
		['See where it all goes', 'Look at one bill'],
		['Pick what to cut back', 'Cancel or swap one thing'],
		['Chip away at it', 'Put a bit towards it']
	],
	tidy: [
		['Start somewhere small', 'Clear one drawer'],
		['One room at a time', 'Tidy for 15 minutes'],
		['Find a home for the rest', 'Take one bag to the op shop']
	],
	trip: [
		['Pick where and when', 'Spend 20 minutes looking'],
		['Save up for it', 'Put some money away'],
		['Book the big things', 'Sort one booking'],
		['Plan the fun bits', 'Find one thing to do there']
	],
	study: [
		['Work out what’s left', 'Spend 20 minutes on a list'],
		['Get into a rhythm', 'Study for 25 minutes'],
		['Finish it off', 'Tick off one small task']
	],
	reno: [
		['Work out what I want', 'Save one idea'],
		['Price it up', 'Get one quote or price'],
		['Save up for it', 'Put some money away'],
		['Get it done', 'Tick off one small job']
	],
	garden: [
		['Pick what to grow', 'Spend 20 minutes reading up'],
		['Get the spot ready', 'Spend 15 minutes in the garden'],
		['Plant it', 'Plant one thing'],
		['Look after it', 'Water the plants']
	],
	pet: [
		['Work out what suits us', 'Spend 20 minutes reading up'],
		['Save up for the costs', 'Put some money away'],
		['Get the place ready', 'Sort one thing for them'],
		['Meet a few', 'Message one breeder or shelter']
	],
	share: [
		['Pick what it’s about', 'Jot down one idea'],
		['Make the first one', 'Spend 30 minutes on it'],
		['Put it out there', 'Share one thing'],
		['Keep it going', 'Spend 30 minutes on the next one']
	],
	plan: [
		['Work out what’s involved', 'Spend 20 minutes on a list'],
		['Price it up', 'Get one quote or price'],
		['Sort the big things', 'Tick off one small job'],
		['Finish it off', 'Tick off one small job']
	],
	// Not projects with an end to them, and a list of stages would only be pressure.
	drinking: [],
	mind: [],
	quit: [],
	eat: [],
	sleep: [],
	screen: [],
	balance: [],
	people: [],
	out: [],
	give: [],
	partner: [],
	baby: [],
	body: [],
	water: [],
	ease: [],
	green: [],
	kids: [],
	dating: []
};

const ANYTHING: [string, string][] = [
	['Look into it', 'Spend 20 minutes reading up'],
	['Get what I need', 'Tick one thing off the list'],
	['Make a start', 'Spend 20 minutes on it'],
	['Finish the first bit', 'Spend 20 minutes on it']
];

/** Parts to start from, to change or bin. None for goals that aren't something you finish. */
export function suggestedParts(title: string): Part[] {
	// "Read 24 books" is already in parts, and a part's step would change what's being counted.
	const pace = paceIn(title);
	if (pace && pace.per !== 'week') return [];
	if (isBeing(title) || ownStep(title)) return [];
	const kind = kindOf(title);
	return (kind ? PARTS[kind] : ANYTHING).map(part);
}

/** The part they're on: the first that isn't done, or -1. */
export const nowPart = (parts: Part[]) => parts.findIndex((entry) => !entry.doneOn);

/**
 * A part done, or not after all, and the steps that go with where that leaves them. The step
 * they were on is kept with its part, so going back brings back any changes to it.
 */
export function finishPart(
	goal: Pick<Goal, 'parts' | 'step' | 'moreSteps'>,
	index: number,
	doneOn: string | null
): Pick<Goal, 'parts' | 'step' | 'moreSteps'> {
	const before = nowPart(goal.parts);
	const parts = goal.parts.map((entry, at) => ({
		...entry,
		step: at === before ? goal.step : entry.step,
		...(at === before && { more: goal.moreSteps ?? [] }),
		doneOn: at === index ? doneOn : entry.doneOn
	}));
	const now = nowPart(parts);
	const next = now !== before ? parts[now] : undefined;
	return next?.step
		? { parts, step: next.step, moreSteps: next.more ?? [] }
		: { parts, step: goal.step, moreSteps: goal.moreSteps ?? [] };
}

/** Whether a part is about money, so it can offer a savings pot. */
export const isSaving = ({ title }: Part) =>
	/\b(sav(e|ing)|afford|budget|money|pot)\b/i.test(title);
