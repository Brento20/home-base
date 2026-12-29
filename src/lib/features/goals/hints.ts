/**
 * What a goal is about, from its own words, so everything around it suits: the steps to pick from,
 * the examples in the boxes, and whether workouts or dinners could ever count. A goal it can't
 * place gets plain wording, never somebody else's example (leadlighting was once offered a run).
 */
import type { Counts } from './goal.js';
import { themeOf } from './helpers.js';
import { IDEAS, type Idea } from './ideas.js';
import { paceIn } from './pace.js';

export type Kind =
	| 'move'
	| 'cook'
	| 'read'
	| 'write'
	| 'craft'
	| 'learn'
	| 'work'
	| 'job'
	| 'balance'
	| 'save'
	| 'spend'
	| 'eat'
	| 'sleep'
	| 'screen'
	| 'quit'
	| 'tidy'
	| 'people'
	| 'out'
	| 'trip'
	| 'drinking'
	| 'mind';

// In order: "learn to swim" is about swimming, and "run a business" isn't about running.
const WORDS: [Kind, RegExp][] = [
	['balance', /\b(work less|working less|less work|work(ing)? late|work[ -]life|overtime)\b/],
	['job', /\b(jobs?|career|promotion|promoted|pay ?rise)\b/],
	[
		'spend',
		/\b(debts?|credit cards?|afterpay|mortgage|pay(ing)? off|budget\w*|(spend|buy|shop)(ing)? less|(stop|quit) (buying|shopping)|less shopping)\b/
	],
	['work', /\b(business|side hustle|startup|freelanc\w*)\b/],
	[
		'save',
		/\b(sav(e|ing) (up|for|money)|savings|sav(e|ing) \$?\d+|house deposit|buy(ing)? (a|my|our)( \w+)? (house|home|place|flat|car))\b/
	],
	[
		'craft',
		/\b(crafts?|crafting|lead ?light\w*|stained glass|glass ?(making|work|blowing)|pottery|ceramics?|paint(ing)?|draw(ing)?|sew(ing)?|knit(ting)?|crochet\w*|woodwork\w*|embroider\w*|jewellery|quilt\w*|weav(e|ing)|print ?making|scrapbook\w*)\b/
	],
	[
		'move',
		/\b(run|running|walk(s|ing)?|gym|swim(ming)?|laps|fit|fitter|fitness|exercis\w*|work ?outs?|yoga|pilates|cycl\w*|bike|hik(e|es|ing)|marathon|lift(ing)? weights|weights|stronger|(get|be) (moving|active)|move more|surf(ing)?|climbing|stretch(ing)?|\d+ ?km?)\b/
	],
	// Before cooking and reading, which are only what they'd do less of, or the thing being written.
	['screen', /\b(phone|screens?|screen ?time|scroll\w*|social media|instagram|tiktok|less tv)\b/],
	['write', /\b(writ(e|ing)|journal(l?ing)?|blog(ging)?|poetry|poems?)\b/],
	[
		'quit',
		/\b(quit(ting)?|smok(e|ing)|cigarettes?|vap(e|es|ing)|nicotine|gambl\w*|biting|give up|giving up)\b/
	],
	[
		'eat',
		/\b(eat(ing)?|diet|sugar|vegetarian|vegan|veg(gie)?s?|(lose|losing) (weight|\d+ ?(kgs?|kilos?))|lose some weight|junk food)\b/
	],
	[
		'cook',
		/\b(cook(?!(ing)? less)(ing)?|dinners?|bak(e|ing)|recipes?|meals?|takeaway|uber ?eats)\b/
	],
	['read', /\b(read|reading|books?|novels?)\b/],
	['sleep', /\b(sleep(ing)?|bedtime|(up|wake) early|(get|wake) up earlier|early nights?)\b/],
	['tidy', /\b(declutter\w*|tid(y|ier|ying)|clean(ing)?( up| out)?|organis\w*|clear out)\b/],
	['out', /\b(live music|gigs?|concerts?|theatre|festivals?|galler(y|ies)|museums?|shows)\b/],
	['trip', /\b(travel(ling)?|trips?|holidays?|camping|overseas)\b/],
	[
		'learn',
		/\b(learn(ing)?|practi[sc]e|licen[cs]e|language|guitar|piano|spanish|french|italian|japanese)\b/
	],
	['mind', /\b(meditat\w*|mindful\w*|happier|be happy|more present|therapy|calmer)\b/],
	[
		'people',
		/\b(friends?|mum|mom|dad|family|parents|nan|nanna|grandma|grandpa|pop|brother|sister|kids|neighbours?)\b/
	]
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
	write: {
		steps: ['Write for 15 minutes', 'Write one page', 'Jot down one idea'],
		stop: 'Have a rough first bit'
	},
	job: {
		steps: ['Look at what’s out there', 'Message one person', 'Spend 20 minutes on my resume'],
		stop: 'Have had one good chat about it'
	},
	balance: {
		steps: ['Finish on time', 'Take a proper lunch break', 'No work messages tonight'],
		stop: 'Have one night a week that’s mine'
	},
	spend: {
		steps: ['Have a no-spend day', 'Bring lunch from home', 'Look at one bill'],
		stop: 'Know where it all goes'
	},
	eat: {
		steps: ['Cook something fresh', 'Have a veggie lunch', 'Try one new recipe'],
		stop: 'Have three easy meals I like'
	},
	sleep: {
		steps: ['Phone away an hour before bed', 'In bed by ten', 'Read before bed'],
		stop: 'Have a wind-down I like'
	},
	screen: {
		steps: ['Phone in another room for an hour', 'Phone away an hour before bed', 'Read ten pages'],
		stop: 'Have one evening a week without it'
	},
	quit: {
		steps: [
			'Do something else when I feel like it',
			'Ask someone to back me up',
			'Go for a walk instead'
		],
		stop: 'Know what helps when it’s hard'
	},
	tidy: {
		steps: ['Clear one drawer', 'Tidy for 15 minutes', 'Take one bag to the op shop'],
		stop: 'Have one room I love'
	},
	people: {
		steps: ['Message someone', 'Call or see someone I miss', 'Say yes to something'],
		stop: 'Have a regular catch-up'
	},
	out: {
		steps: ['Look up what’s on', 'Ask a friend along', 'Book one thing'],
		stop: 'Have something booked'
	},
	trip: {
		steps: ['Spend 20 minutes planning', 'Put some money away', 'Look at one place to stay'],
		stop: 'Have the dates picked'
	},
	save: { steps: stepsOf('save'), stop: 'Be a quarter of the way there' },
	drinking: { steps: stepsOf('drinking'), stop: 'Have a favourite night that isn’t the pub' },
	mind: { steps: stepsOf('mind'), stop: 'Have one thing that’s just mine' }
};

/** Steps to tap (none for a goal it can't place), and what the boxes show until they're filled. */
export function hintsFor(title: string): { steps: string[]; step: string; stop: string } {
	const kind = kindOf(title);
	const pace = paceIn(title);
	const stop = kind ? HINTS[kind].stop : 'Have made a start';
	// Counting something: the step is what one of them is, not something that leads up to it.
	if (pace?.step && pace.per !== 'week') return { steps: [pace.step], step: pace.step, stop };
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
