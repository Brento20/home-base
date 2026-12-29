/**
 * Places to start, for someone who knows they want something but not what. Each comes with a step
 * small enough for a bad day and a pace with slack in it. The first two count themselves from what
 * people already do here (workouts, dinners cooked).
 */
import type { Counts } from './goal.js';

export interface Idea {
	id: string;
	/** What the button says, and the goal it sets: the same words, so a tap is no surprise. */
	title: string;
	/** Needs finishing ("Save up for…"): a tap puts these in the box to carry on from. */
	begins?: string;
	step: string;
	times: number;
	counts: Counts;
	/** Other steps to pick from, for goals where the right one is personal. */
	steps?: string[];
	/** What it can bring to Money (helpers.ts). */
	money?: 'pot' | 'kept';
}

export const IDEAS: Idea[] = [
	{
		id: 'move',
		title: 'Move more',
		step: 'Move for 20 minutes',
		times: 3,
		counts: 'workouts'
	},
	{
		id: 'cook',
		title: 'Cook at home more',
		step: 'Cook dinner',
		times: 2,
		counts: 'dinners'
	},
	{
		id: 'read',
		title: 'Read more',
		step: 'Read ten pages',
		times: 4,
		counts: 'taps'
	},
	{
		id: 'people',
		title: 'See my friends more',
		step: 'Call or see someone I miss',
		times: 1,
		counts: 'taps'
	},
	{
		id: 'nights',
		title: 'Have more nights in',
		step: 'Have a good night in',
		times: 1,
		counts: 'taps',
		steps: ['Have a good night in', 'Have a friend over instead', 'Home by midnight'],
		money: 'kept'
	},
	{
		id: 'drinking',
		title: 'Drink a bit less',
		step: 'Have a night off drinking',
		times: 3,
		counts: 'taps',
		steps: [
			'Have a night off drinking',
			'Start with something alcohol-free',
			'Plan a night without it'
		],
		money: 'kept'
	},
	{
		id: 'mind',
		title: 'Look after my mental health',
		step: 'Get outside for ten minutes',
		times: 3,
		counts: 'taps',
		steps: [
			'Get outside for ten minutes',
			'Phone away an hour before bed',
			'Talk to someone I like',
			'Do one thing just for me'
		]
	},
	{
		id: 'learn',
		title: 'Learn something new',
		begins: 'Learn ',
		step: 'Practise for 15 minutes',
		times: 3,
		counts: 'taps'
	},
	{
		id: 'save',
		title: 'Save up for something good',
		begins: 'Save up for ',
		step: 'Put some money away',
		times: 1,
		counts: 'taps',
		steps: ['Put some money away', 'Have a no-spend day', 'Bring lunch from home'],
		money: 'pot'
	}
];
