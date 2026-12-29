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
		label: 'Look after my money',
		line: 'Spend a bit less, save a bit more',
		icon: 'wallet',
		title: 'Get better with money',
		step: 'Have a no-spend day',
		times: 2,
		counts: 'taps'
	},
	{
		id: 'rest',
		label: 'Slow down',
		line: 'Sleep, quiet, less phone',
		icon: 'moon',
		title: 'Get more rest',
		step: 'Phone away an hour before bed',
		times: 3,
		counts: 'taps'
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
