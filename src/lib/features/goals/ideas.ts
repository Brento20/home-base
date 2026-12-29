/**
 * Places to start, for someone who knows they want something but not what. Each comes with a step
 * small enough for a bad day and a pace with slack in it. The first two count themselves from what
 * people already do here (workouts, dinners cooked).
 */
import type { Counts } from './goal.js';

export interface Idea {
	id: string;
	label: string;
	title: string;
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
		label: 'Move more',
		title: 'Get moving most weeks',
		step: 'Move for 20 minutes',
		times: 3,
		counts: 'workouts'
	},
	{
		id: 'cook',
		label: 'Cook at home',
		title: 'Cook at home more',
		step: 'Cook dinner',
		times: 2,
		counts: 'dinners'
	},
	{
		id: 'read',
		label: 'Read more',
		title: 'Read more books',
		step: 'Read ten pages',
		times: 4,
		counts: 'taps'
	},
	{
		id: 'people',
		label: 'See my people',
		title: 'Keep up with my people',
		step: 'Call or see someone I miss',
		times: 1,
		counts: 'taps'
	},
	{
		id: 'learn',
		label: 'Learn something',
		title: 'Learn something new',
		step: 'Practise for 15 minutes',
		times: 3,
		counts: 'taps'
	},
	{
		id: 'save',
		label: 'Save up',
		title: 'Save up for something good',
		step: 'Put some money away',
		times: 1,
		counts: 'taps',
		steps: ['Put some money away', 'Have a no-spend day', 'Bring lunch from home'],
		money: 'pot'
	},
	{
		id: 'nights',
		label: 'More nights in',
		title: 'Have more nights in',
		step: 'Have a good night in',
		times: 1,
		counts: 'taps',
		steps: ['Have a good night in', 'Have a friend over instead', 'Home by midnight'],
		money: 'kept'
	},
	{
		id: 'drinking',
		label: 'Drink a bit less',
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
		label: 'Look after my head',
		title: 'Look after my head',
		step: 'Get outside for ten minutes',
		times: 3,
		counts: 'taps',
		steps: [
			'Get outside for ten minutes',
			'Phone away an hour before bed',
			'Talk to someone I like',
			'Do one thing just for me'
		]
	}
];
