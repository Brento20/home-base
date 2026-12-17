/**
 * The categories an expense can be tagged with. Keys match the database check constraints
 * (latest: supabase/migrations/20261224000000_expense_categories.sql); colours come from the
 * chart tokens. Every place a category shows, its name shows beside its colour: with twelve,
 * colour alone can't tell them apart for everyone.
 */
export const CATEGORIES = [
	{ key: 'rent', label: 'Rent', colour: 'var(--chart-1)' },
	{ key: 'groceries', label: 'Groceries', colour: 'var(--chart-2)' },
	{ key: 'utilities', label: 'Utilities', colour: 'var(--chart-3)' },
	{ key: 'internet', label: 'Internet', colour: 'var(--chart-4)' },
	{ key: 'eating_out', label: 'Eating out', colour: 'var(--chart-5)' },
	{ key: 'events', label: 'Events', colour: 'var(--chart-6)' },
	{ key: 'transport', label: 'Transport', colour: 'var(--chart-7)' },
	{ key: 'household', label: 'Household', colour: 'var(--chart-8)' },
	{ key: 'entertainment', label: 'Entertainment', colour: 'var(--chart-9)' },
	{ key: 'night_out', label: 'Night out', colour: 'var(--chart-10)' },
	{ key: 'repayment', label: 'Repayment', colour: 'var(--chart-11)' },
	{ key: 'other', label: 'Other', colour: 'var(--chart-other)' }
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]['key'];

const byKey = new Map<string, (typeof CATEGORIES)[number]>(CATEGORIES.map((c) => [c.key, c]));

export const isCategory = (value: string): value is CategoryKey => byKey.has(value);
export const categoryLabel = (key: string) => byKey.get(key)?.label ?? 'Other';
export const categoryColour = (key: string) => byKey.get(key)?.colour ?? 'var(--chart-other)';

/**
 * A best guess at the category from what it was for, so the add form can fill it in as you type
 * and keep the category picker tucked away. Words, not substrings ("gas bill", not "Vegas"), the
 * names Australians say (Woolies, Bunnings, NBN, Opal), and null when nothing fits, so the form
 * keeps what it had. Earlier lists win: "Uber Eats" is eating out before "Uber" is transport.
 */
const CATEGORY_WORDS: [CategoryKey, string[]][] = [
	// First, so "Paying Chris back for dinner" is a repayment, not eating out.
	[
		'repayment',
		[
			'repayment',
			'repay',
			'repaid',
			'pay back',
			'paying back',
			'paid back',
			'payback',
			'loan',
			'iou'
		]
	],
	[
		'eating_out',
		[
			'uber eats',
			'menulog',
			'doordash',
			'deliveroo',
			'takeaway',
			'take away',
			'restaurant',
			'cafe',
			'café',
			'coffee',
			'coffees',
			'brunch',
			'lunch',
			'dinner',
			'breakfast',
			'pizza',
			'dumplings',
			'sushi',
			'ramen',
			'thai',
			'burgers',
			'yum cha',
			'kebab'
		]
	],
	// After eating out, so "Pub lunch" is lunch; "Drinks at the pub" is a night out.
	[
		'night_out',
		[
			'night out',
			'pub',
			'bar',
			'drinks',
			'beers',
			'cocktails',
			'wine bar',
			'club',
			'clubbing',
			'nightclub',
			'karaoke',
			'bottle shop',
			'bottlo'
		]
	],
	['rent', ['rent', 'bond', 'lease']],
	[
		'utilities',
		[
			'electricity',
			'electric',
			'power',
			'gas',
			'gas bill',
			'water',
			'water bill',
			'energy',
			'agl',
			'origin',
			'energyaustralia',
			'council rates',
			'rates',
			'strata'
		]
	],
	[
		'internet',
		[
			'internet',
			'nbn',
			'wifi',
			'wi-fi',
			'broadband',
			'phone',
			'mobile',
			'telstra',
			'optus',
			'vodafone'
		]
	],
	[
		'groceries',
		[
			'groceries',
			'grocery',
			'supermarket',
			'woolies',
			'woolworths',
			'coles',
			'aldi',
			'iga',
			'harris farm',
			'costco',
			'food shop',
			'shopping',
			'fruit',
			'veggies',
			'butcher',
			'bakery'
		]
	],
	// Before events, so "Concert tickets" is entertainment.
	[
		'entertainment',
		[
			'concert',
			'gig',
			'movie',
			'movies',
			'cinema',
			'theatre',
			'show',
			'comedy',
			'netflix',
			'spotify',
			'stan',
			'binge',
			'disney',
			'streaming',
			'games',
			'bowling',
			'arcade',
			'museum',
			'zoo'
		]
	],
	['events', ['tickets', 'ticket', 'festival', 'party', 'birthday', 'present', 'gift', 'wedding']],
	[
		'transport',
		[
			'uber',
			'taxi',
			'didi',
			'opal',
			'petrol',
			'fuel',
			'parking',
			'toll',
			'tolls',
			'train',
			'bus',
			'ferry',
			'rego',
			'car service',
			'flight',
			'flights'
		]
	],
	[
		'household',
		[
			'bunnings',
			'ikea',
			'kmart',
			'target',
			'cleaning',
			'cleaner',
			'cleaning supplies',
			'toilet paper',
			'furniture',
			'plumber',
			'electrician',
			'repairs',
			'hardware',
			'homewares',
			'laundry',
			'detergent',
			'plants'
		]
	]
];

const wordsOf = (text: string) =>
	` ${text
		.toLowerCase()
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/['’]s\b/g, '')
		.replace(/[^a-z0-9-]+/g, ' ')
		.trim()} `;

export function guessCategory(text: string): CategoryKey | null {
	const words = wordsOf(text);
	if (words.trim() === '') return null;
	// "Paying Chris back", "paid Sam back for the tickets": a name can sit inside the phrase.
	if (/ (pay|paying|paid|pays) (\S+ ){0,3}back /.test(words)) return 'repayment';
	for (const [key, phrases] of CATEGORY_WORDS) {
		if (phrases.some((phrase) => words.includes(` ${wordsOf(phrase).trim()} `))) return key;
	}
	return null;
}
