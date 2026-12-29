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
	| 'study'
	| 'reno'
	| 'garden'
	| 'pet'
	| 'give'
	| 'partner'
	| 'baby'
	| 'body'
	| 'water'
	| 'share'
	| 'ease'
	| 'plan'
	| 'green'
	| 'kids'
	| 'dating'
	| 'drinking'
	| 'mind';

// In order: "learn to swim" is about swimming, and "run a business" isn't about running.
const WORDS: [Kind, RegExp][] = [
	// Someone hoping for a baby doesn't need a plan or a shopping list: only to be looked after.
	['baby', /\b(pregnan\w*|(have|having|start(ing)?) a (baby|family)|ivf|conceive)\b/],
	[
		'ease',
		/\b((cook|clean|tidy|iron)(ing)? less|(less|fewer) (cooking|cleaning|housework|chores|ironing))\b/
	],
	[
		'balance',
		/\b(work less|working less|less work|work(ing)? late|work[ -]life|overtime|break from work)\b/
	],
	['job', /\b(jobs?|raise|career|promotion|promoted|pay ?rise)\b/],
	[
		'spend',
		/\b(debts?|financ\w*|money sorted|credit cards?|afterpay|mortgage|pay(ing)? off|budget\w*|(spend|buy|shop)(ing)? less|(stop|quit) (buying|shopping)|less shopping)\b/
	],
	[
		'reno',
		/\b((fix|repair|restor)(e|ing)? (the|my|an?|up) (?!sleep|diet|finances|money|relationship|posture|back)|paint(ing)? (the|my|a) (\w+ )?(room|house|fence|walls?))/
	],
	['kids', /\b(kids?|children|son|daughter|step ?kids|(better|more present) (dad|mum|parent))\b/],
	[
		'work',
		/\b(business|side hustle|(build|make|launch) (an?|my) (app|website|game)|startup|freelanc\w*)\b/
	],
	[
		'save',
		/\b(sav(e|ing) (up|for|money)|savings|sav(e|ing) \$?\d+|house deposit|emergency fund|rainy day fund|buy(ing)? (a|my|our)( \w+)? (house|home|place|flat|car))\b/
	],
	[
		'craft',
		/\b(crafts?|crafting|lead ?light\w*|stained glass|glass ?(making|work|blowing)|pottery|ceramics?|paint(ing)?|draw(ing)?|sew(ing)?|knit(ting)?|crochet\w*|woodwork\w*|embroider\w*|jewellery|quilt\w*|weav(e|ing)|print ?making|scrapbook\w*)\b/
	],
	[
		'move',
		/\b(tennis|footy|football|soccer|netball|basketball|cricket|golf|triathlon|handstand|cartwheel|splits|toes|abs|push ?ups?|pull ?ups?|danc(e|ing)|rid(e|ing)|climb|run|running|walk(s|ing)?|gym|swim(ming)?|laps|fit|fitter|fitness|exercis\w*|work ?outs?|yoga|pilates|cycl\w*|bike|hik(e|es|ing)|marathon|lift(ing)? weights|weights|stronger|(get|be) (moving|active)|move more|surf(ing)?|climbing|stretch(ing)?|\d+ ?km?)\b/
	],
	// Before cooking and reading, which are only what they'd do less of, or the thing being written.
	[
		'screen',
		/\b(phone|doom ?scrolling|video games?|gam(e|ing) less|less gaming|screens?|screen ?time|scroll\w*|social media|instagram|tiktok|less tv)\b/
	],
	[
		'share',
		/\b(youtube\w*|podcast\w*|post(ing)? (on|more|online)|newsletter|tik ?toks?|stream(ing)?|channel)\b/
	],
	['write', /\b(writ(e|ing)|journal(l?ing)?|blog(ging)?|poetry|poems?)\b/],
	[
		'quit',
		/\b(quit(ting)?|smok(e|ing)|cigarettes?|vap(e|es|ing)|nicotine|gambl\w*|biting|give up|giving up)\b/
	],
	[
		'eat',
		/\b(eat(ing)?|snack\w*|gluten|dairy|protein|lose the( \w+)? weight|diet|sugar|vegetarian|vegan|veg(gie)?s?|(lose|losing) (weight|\d+ ?(kgs?|kilos?))|lose some weight|junk food)\b/
	],
	[
		'cook',
		/\b(cook(?!(ing)? less)(ing)?|dinners?|bak(e|ing)|recipes?|meals?|takeaway|uber ?eats)\b/
	],
	['water', /\b((drink|have) (more|enough) water|more water|hydrat\w*)\b/],
	[
		'study',
		/\b(degree|uni|university|tafe|stud(y|ying|ies)|course|thesis|phd|masters|diploma|exams?|school|graduate|certificate)\b/
	],
	['read', /\b(read|reading|books?|novels?)\b/],
	[
		'sleep',
		/\b(sleep(ing)?|(go(ing)?|get(ting)?) to bed|bedtime|(up|wake) early|(wake|get|getting) up (at|by|before)|(get|wake) up earlier|early nights?)\b/
	],
	['tidy', /\b(declutter\w*|tid(y|ier|ying)|clean(ing)?( up| out)?|organis\w*|clear out)\b/],
	[
		'reno',
		/\b(renovat\w*|reno|redecorat\w*|decorat\w*|bathroom|kitchen|bedroom|deck|diy|fix up|do up|shed|garage)\b/
	],
	[
		'garden',
		/\b(garden\w*|grow(ing)? (my own|veg\w*|food|flowers|herbs|tomatoes|something)|vegetable patch|vegie patch|veggie patch|plants?|compost\w*|herbs)\b/
	],
	['pet', /\b(foster|adopt|dogs?|pupp(y|ies)|cats?|kittens?|pets?|chickens|chooks)\b/],
	['out', /\b(live music|gigs?|concerts?|theatre|festivals?|galler(y|ies)|museums?|shows)\b/],
	['trip', /\b(travel(ling)?|trips?|holidays?|camping|overseas|gap year|northern lights)\b/],
	[
		'mind',
		/\b(grat(eful|itude)|meditat\w*|mindful\w*|happier|be happy|more present|worry\w*|kinder to myself|self[ -]?care|griev\w*|grief|my ex|heartbreak|therapy|calmer)\b/
	],
	[
		'learn',
		/\b(learn(ing)?|practi[sc]e|licen[cs]e|(p|l) plates|language|chess|cod(e|ing)|sing(ing)?|choir|band|drums|violin|ukulele|guitar|piano|spanish|french|italian|japanese)\b/
	],
	['dating', /\b(dates|dating|(find|meet) (a partner|love|someone)|fall in love)\b/],
	['green', /\b(waste|plastic|recycl\w*|sustainab\w*|greener|carbon|environment|op ?shop)\b/],
	[
		'plan',
		/\b(wedding|married|mov(e|ing) (out|in|house|home|to|interstate)|tax|solar|visa|passport|party)\b/
	],
	[
		'partner',
		/\b(better partner|my partner|husband|wife|boyfriend|girlfriend|relationship|marriage|date nights?)\b/
	],
	[
		'give',
		/\b(volunteer\w*|donat(e|ing) (to|money|more)|charity|fundrais\w*|give back|community)\b/
	],
	[
		'body',
		/\b(dentist|doctor|gp|check ?ups?|skin check|physio|rehab|recover\w*|surgery|injury|diabetes|asthma|blood pressure|(give|donate) blood|back pain|sore back)\b/
	],
	[
		'people',
		/\b(friends?|mum|mom|dad|family|parents|nan|nanna|grandma|grandpa|pop|brother|sister|neighbours?|housemates?|social(ise|ising)?)\b/
	],
	// Last: doing less of something nothing above knows about.
	['quit', /^(?!.*procrastinat).*\b(less|fewer|stop(ping)?|no more|cut(ting)? (out|down|back))\b/]
];

export function kindOf(title: string): Kind | null {
	const words = title.toLowerCase();
	const found = themeOf({ title, step: '' }) ?? WORDS.find(([, test]) => test.test(words))?.[0];
	// "Go to Greece": a place, by its capital.
	return (
		found ??
		(/^go (back )?to (the )?/i.test(title) && / to (the )?[A-Z]/.test(title) ? 'trip' : null)
	);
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
	study: {
		steps: ['Study for 25 minutes', 'Read over my notes', 'Tick off one small task'],
		stop: 'Have the first bit handed in'
	},
	reno: {
		steps: ['Tick off one small job', 'Get one quote or price', 'Spend 20 minutes planning'],
		stop: 'Have one corner finished'
	},
	garden: {
		steps: ['Spend 15 minutes in the garden', 'Water the plants', 'Plant one thing'],
		stop: 'Have something growing'
	},
	pet: {
		steps: [
			'Spend 20 minutes reading up',
			'Talk to someone who has one',
			'Sort one thing for them'
		],
		stop: 'Know what we’d need'
	},
	give: {
		steps: ['Look up one place to help', 'Message them', 'Give an hour'],
		stop: 'Have done it once'
	},
	partner: {
		steps: ['Have an hour with no phones', 'Do one kind thing', 'Plan something together'],
		stop: 'Have a night out to look back on'
	},
	baby: {
		steps: ['Do one thing just for me', 'Talk to someone I trust', 'Have an early night'],
		stop: 'Have one thing to look forward to'
	},
	body: {
		steps: ['Book the appointment', 'Do one thing they suggested', 'Take it gently today'],
		stop: 'Have the next one booked'
	},
	water: {
		steps: [
			'Have a glass with lunch',
			'Fill a bottle in the morning',
			'Have a glass when I wake up'
		],
		stop: 'Do it without thinking'
	},
	share: {
		steps: ['Jot down one idea', 'Spend 30 minutes making one', 'Share one thing'],
		stop: 'Have the first one out'
	},
	plan: {
		steps: ['Tick off one small job', 'Spend 20 minutes planning', 'Talk to someone who’s done it'],
		stop: 'Have the first big thing sorted'
	},
	green: {
		steps: [
			'Take my own cup or bag',
			'Fix or borrow one thing',
			'Go without one thing I don’t need'
		],
		stop: 'Do one swap without thinking'
	},
	kids: {
		steps: ['Do one thing they pick', 'Have an hour with no phones', 'Read or play together'],
		stop: 'Have a thing that’s just ours'
	},
	dating: {
		steps: [
			'Say yes to something new',
			'Ask a friend who they know',
			'Go somewhere I’d like anyway'
		],
		stop: 'Have had one good night out'
	},
	ease: {
		steps: ['Swap a turn with someone', 'Do the easy version', 'Leave one thing for tomorrow'],
		stop: 'Have one night a week off it'
	},
	save: { steps: stepsOf('save'), stop: 'Be a quarter of the way there' },
	drinking: { steps: stepsOf('drinking'), stop: 'Have a favourite night that isn’t the pub' },
	mind: { steps: stepsOf('mind'), stop: 'Have one thing that’s just mine' }
};

/** True of any goal, for one it can't place: never somebody else's example. */
const ANYTHING = {
	steps: ['Spend 20 minutes on it', 'Do one small bit', 'Talk to someone about it'],
	stop: 'Have made a start'
};
/** For a way of being, which there's nothing to spend 20 minutes on. */
const BEING = {
	steps: [
		'Try it once today',
		'Write down a time it went well',
		'Talk to someone I trust about it'
	],
	stop: 'Notice it getting easier'
};

/** "Be more patient", "Learn to say no": not something with a list, stages or a finish. */
export const isBeing = (title: string) =>
	/^(i want to )?(be|being|feel|become|laugh|smile|speak up|stand up|trust|say|learn to (say|let|love|trust|be))\b|confiden/i.test(
		title.trim()
	);

/**
 * A goal that's already something to do ("Go to church", "Play more board games") is its own best
 * step. Null when it's too big or too vague to be one.
 */
export function ownStep(title: string): string | null {
	const words = title.trim().replace(/\s+/g, ' ');
	if (
		!/^(play|go to|go on|sing|dance|ride|walk|watch|take|pack|pray|floss|stretch|meditate|journal|try|make (?:the|my) bed|do \w+$|call|visit|spend time|practi[sc]e|wear|listen to)\b/i.test(
			words
		) ||
		/\d|\b(a|an|nothing|better|less|fewer|only|and|over|off|up|uni|university)\b/i.test(words) ||
		// "Go to Japan" is a trip.
		/^[Gg]o to (the )?[A-Z]/.test(words)
	)
		return null;
	const step = words
		.replace(/\b(more|most|every|each) ?(days?|nights?|mornings?|weeks?|months?|often)?\b/gi, '')
		.replace(/\b(daily|weekly|monthly|regularly|often)\b/gi, '')
		.replace(/\s+/g, ' ')
		.trim();
	return /^(go to|go on|play|take|watch|spend time|listen to|wear|call|visit)$/i.test(step) ||
		step.length > 60
		? null
		: step;
}

/** Steps to tap, and what the boxes show until they're filled. */
export function hintsFor(title: string): { steps: string[]; step: string; stop: string } {
	const about = kindOf(title);
	const kind = isBeing(title) && (about === 'learn' || about === 'quit') ? null : about;
	const pace = paceIn(title);
	const found = kind ? HINTS[kind] : isBeing(title) ? BEING : ANYTHING;
	const { stop } = found;
	// Counting something: the step is what one of them is, not something that leads up to it.
	if (pace?.step && pace.per !== 'week') return { steps: [pace.step], step: pace.step, stop };
	const own = pace?.step || ownStep(title);
	const others = found.steps.filter((step) => step.toLowerCase() !== own?.toLowerCase());
	// "Spend 20 minutes on it" adds nothing to a goal that says what to do.
	const steps = !own ? others : kind ? [own, ...others] : [own, 'Do the quick version'];
	return {
		steps: steps.slice(0, 4),
		step: kind || own ? steps[0] : 'Something small, 20 minutes or so',
		stop
	};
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
