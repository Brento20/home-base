/**
 * Places to start, for someone who knows they want something but not what. Each comes with a step
 * small enough for a bad day and a pace with slack in it. The first two count themselves from what
 * people already do here (workouts, dinners cooked).
 */
import type { GlyphId } from '#lib/icons/glyphs.js';
import type { Counts } from './goal.js';

export interface Idea {
	id: string;
	label: string;
	line: string;
	icon: GlyphId;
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
		line: 'Walks, runs, the gym',
		icon: 'activity',
		title: 'Get moving most weeks',
		step: 'Move for 20 minutes',
		times: 3,
		counts: 'workouts'
	},
	{
		id: 'cook',
		label: 'Cook at home',
		line: 'Fewer takeaways, better dinners',
		icon: 'cooking-pot',
		title: 'Cook at home more',
		step: 'Cook dinner',
		times: 2,
		counts: 'dinners'
	},
	{
		id: 'read',
		label: 'Read more',
		line: 'A page counts',
		icon: 'recipe-book',
		title: 'Read more books',
		step: 'Read ten pages',
		times: 4,
		counts: 'taps'
	},
	{
		id: 'people',
		label: 'See my people',
		line: 'Friends, family, a phone call',
		icon: 'users',
		title: 'Keep up with my people',
		step: 'Call or see someone I miss',
		times: 1,
		counts: 'taps'
	},
	{
		id: 'learn',
		label: 'Learn something',
		line: 'A language, an instrument, a craft',
		icon: 'lightbulb',
		title: 'Learn something new',
		step: 'Practise for 15 minutes',
		times: 3,
		counts: 'taps'
	},
	{
		id: 'save',
		label: 'Save up',
		line: 'A trip, a bond, a rainy day',
		icon: 'wallet',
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
		line: 'Go out a bit less, keep the change',
		icon: 'sofa',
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
		line: 'We count the good nights, never the drinks',
		icon: 'coffee',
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
		line: 'Rest, fresh air, less phone',
		icon: 'moon',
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
	},
	{
		id: 'own',
		label: 'Something else',
		line: 'You already know what it is',
		icon: 'edit',
		title: '',
		step: '',
		times: 2,
		counts: 'taps'
	}
];
