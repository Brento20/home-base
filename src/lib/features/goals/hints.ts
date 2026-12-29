/**
 * What a goal is about, from its own words, so everything around it suits: the steps to pick from,
 * the examples in the boxes, and whether workouts or dinners could ever count. A goal it can't
 * place gets plain wording, never somebody else's example (leadlighting was once offered a run).
 */
import type { Counts } from './goal.js';
import { themeOf } from './helpers.js';
import { IDEAS, type Idea } from './ideas.js';

export type Kind =
	'move' | 'cook' | 'read' | 'craft' | 'learn' | 'work' | 'save' | 'drinking' | 'mind';

// In order: "learn to swim" is about swimming, and "run a business" isn't about running.
const WORDS: [Kind, RegExp][] = [
	['work', /\b(business|side hustle|startup|freelanc\w*|new job|career|promotion)\b/],
	['save', /\b(sav(e|ing) (up|for|money)|savings|sav(e|ing) \$?\d|house deposit|pay off)/],
	[
		'craft',
		/\b(crafts?|crafting|lead ?light\w*|stained glass|glass ?(making|work|blowing)|pottery|ceramics?|paint(ing)?|draw(ing)?|sew(ing)?|knit(ting)?|crochet\w*|woodwork\w*|embroider\w*|jewellery|quilt\w*|weav(e|ing)|print ?making|scrapbook\w*)\b/
	],
	[
		'move',
		/\b(run|running|walk(s|ing)?|gym|swim(ming)?|laps|fit|fitter|fitness|exercis\w*|work ?outs?|yoga|pilates|cycl\w*|bike|hik(e|es|ing)|marathon|lift(ing)? weights|weights|stronger|(get|be) (moving|active)|move more|surf(ing)?|climbing|stretch(ing)?|\d+ ?km?)\b/
	],
	['cook', /\b(cook(ing)?|dinners?|bak(e|ing)|recipes?|meals?|takeaway|uber ?eats)\b/],
	['read', /\b(read|reading|books?|novels?)\b/],
	['learn', /\b(learn(ing)?|practi[sc]e|language|guitar|piano|spanish|french|italian|japanese)\b/]
];

export function kindOf(title: string): Kind | null {
	const words = title.toLowerCase();
	return themeOf({ title, step: '' }) ?? WORDS.find(([, test]) => test.test(words))?.[0] ?? null;
}

const stepsOf = (id: string) => {
	const idea = IDEAS.find((entry) => entry.id === id)!;
	return idea.steps ?? [idea.step];
};

const HINTS: Record<Kind, { steps: string[]; stop: string }> = {
	move: {
		steps: ['Move for 20 minutes', 'Walk around the block', 'Stretch for ten minutes'],
		stop: 'Go further than I can now'
	},
	cook: {
		steps: ['Cook dinner', 'Try one new recipe', 'Bring lunch from home'],
		stop: 'Know four dinners by heart'
	},
	read: {
		steps: ['Read ten pages', 'Read before bed', 'Read with my coffee'],
		stop: 'Finish two books'
	},
	craft: {
		steps: ['Spend 20 minutes making', 'Sketch one idea', 'Watch one how-to'],
		stop: 'Finish one small piece'
	},
	learn: {
		steps: ['Practise for 15 minutes', 'Watch one how-to', 'Try one new thing'],
		stop: 'Get the basics down'
	},
	work: {
		steps: ['Spend 30 minutes on it', 'Tick off one small job', 'Talk to someone who’s done it'],
		stop: 'Have the first bit up and going'
	},
	save: { steps: stepsOf('save'), stop: 'Be a quarter of the way there' },
	drinking: { steps: stepsOf('drinking'), stop: 'Have a favourite night that isn’t the pub' },
	mind: { steps: stepsOf('mind'), stop: 'Have one thing that’s just mine' }
};

/** Steps to tap (none for a goal it can't place), and what the boxes show until they're filled. */
export function hintsFor(title: string): { steps: string[]; step: string; stop: string } {
	const kind = kindOf(title);
	if (!kind)
		return { steps: [], step: 'Something small, 20 minutes or so', stop: 'Have made a start' };
	return { ...HINTS[kind], step: HINTS[kind].steps[0] };
}

/** What can count besides a tick: only what the goal's about, or what it's already set to. */
export function countsFor(title: string, now: Counts): Counts[] {
	const kind = kindOf(title);
	return (['taps', 'workouts', 'dinners'] as const).filter(
		(entry) =>
			entry === 'taps' ||
			entry === now ||
			(entry === 'workouts' && kind === 'move') ||
			(entry === 'dinners' && kind === 'cook')
	);
}

const COMMON = [
	'more',
	'most',
	'weeks',
	'home',
	'something',
	'after',
	'have',
	'with',
	'keep',
	'good'
];
const wordsIn = (text: string) =>
	(text.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((word) => !COMMON.includes(word));

/**
 * Whether a place to start still suits the goal as typed: "Save up for Japan" is still saving up,
 * but leadlighting typed over "Move more" isn't, so that idea's step and workouts mustn't stay.
 */
export function suits(idea: Idea, title: string): boolean {
	const kind = kindOf(title);
	if (kind && kind === kindOf(idea.title)) return true;
	// Practising is right for learning anything, whatever it's called.
	if (idea.id === 'learn' && (!kind || kind === 'craft')) return true;
	// "Japan" typed over "Save up" is what they're saving for.
	if (idea.id === 'save' && !kind) return true;
	return wordsIn(idea.title).some((word) => wordsIn(title).includes(word));
}
