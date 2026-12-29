/**
 * home base's voice: warm, a bit cheeky, said the way you'd say it to the person you live with.
 * Forms ask a question instead of naming themselves ("What's the plan?", not "New plan"),
 * because they really are asking you something. Pages you browse or read (a list, a report, the
 * scores) get a plain name: a question on every screen turns from charming to formulaic fast.
 *
 * Every list here is a set of options. Headings and empty states take one at random per visit
 * (the first is the default, used on first load); placeholder reels scroll through a shuffled
 * pool. Roughly half of each pool is pop culture, with a Sydney accent. References are timeless:
 * classics everyone knows (Mean Girls, Friends, Harry Potter, Home and Away), never this year's
 * trend, so the app doesn't date.
 *
 * Keep each line short enough for one line on a phone, never quote lyrics, and don't put words
 * in a real person's mouth.
 */

// Headings ------------------------------------------------------------------------------------

export const HEADINGS = {
	newPlan: ['What’s the plan?', 'What are we doing?', 'Ooh, what’s on?', 'Make it happen'],
	editPlan: ['Change of plans?', 'Tweak the plan', 'Plot twist?'],
	newTask: ['Another job?', 'Put it on the list', 'Something to do?', 'Add a job'],
	editTask: ['Tweak the task', 'Change of plan?', 'Fix it up'],
	importCalendar: ['Bring your calendar over', 'Move in your calendar'],
	newNote: ['What should everyone know?', 'Jot it down', 'Pin it to the fridge'],
	editNote: ['Update the note', 'Fix it up'],
	newGroup: ['What are we splitting?', 'Who’s chipping in?', 'Start a kitty'],
	addExpense: ['What did it cost?', 'Who’s out of pocket?', 'Another one?'],
	editExpense: ['Fix the numbers', 'Adjust the damage'],
	settleUp: ['Squaring up?', 'Time to square up', 'Paying it back'],
	reports: ['Reports'],
	postUpdate: ['What’s new at home?', 'Got news?', 'Spill the tea', 'Tell the house'],
	scores: ['Scores'],
	pastTasks: ['Done and dusted', 'Look what you did'],
	pastLists: ['Ticked off', 'Done and dusted'],
	setupProfile: ['Tell us about you', 'Who’s this, then?', 'Let’s meet you'],
	editProfile: ['About you', 'You, in a nutshell'],
	buildHome: ['Name your place', 'Give it a name'],
	joinHome: ['Knock knock', 'Find your people'],
	signUp: ['Make yourself at home', 'Pull up a chair'],
	signIn: ['Welcome back', 'Hey, you’re back'],
	forgotPassword: ['Forgot it? Happens', 'Let’s get you back in'],
	newPassword: ['Pick a new password', 'Fresh start'],
	checkEmail: ['Check your inbox', 'Look out for an email'],
	homeSettings: ['House rules', 'Home settings'],
	groupSettings: ['Group settings', 'Tidy up the group'],
	dinner: ['Dinner'],
	newRecipe: ['Add a recipe', 'Share the secret recipe', 'What’s the recipe?'],
	editRecipe: ['Tweak the recipe', 'Fix up the recipe']
} as const;

// Placeholder reels ---------------------------------------------------------------------------

export const PLACEHOLDERS = {
	planTitle: [
		'Shucking oysters on the beach?',
		'Brunch with Gaga?',
		'Bondi to Coogee walk?',
		'Second breakfast?',
		'Dumplings in Haymarket?',
		'Wearing pink on Wednesday?',
		'Bunnings sausage sizzle run?',
		'A Back to the Future marathon?',
		'Picnic at the Botanic Garden?',
		'Mario Kart grudge match?',
		'Trivia at the local?',
		'A Bluey marathon?'
	],
	planWhere: [
		'The couch, obviously',
		'Bondi Icebergs',
		'Central Perk',
		'Mamak, Haymarket',
		'Ramsay Street',
		'The backyard',
		'Summer Bay',
		'The Opera House steps',
		'The Bluey house',
		'Our place'
	],
	planNotes: [
		'BYO snacks',
		'Nobody puts Baby in a corner',
		'Spoilers will not be tolerated',
		'Bring a jumper, it gets cold',
		'I’ll drive, you DJ',
		'Fancy dress: Clueless plaid encouraged',
		'Someone remember to book',
		'Full Kath & Kim energy, please',
		'Leave room for dessert'
	],
	task: [
		'Take the bins out',
		'Water the monstera',
		'Descale the kettle',
		'Clean the fridge before we need Ghostbusters',
		'Book the plumber',
		'Defrost the freezer, Elsa',
		'Vacuum like we’re on The Block',
		'Change the sheets',
		'Feed the sourdough starter',
		'Marie Kondo the linen cupboard',
		'Fold the washing mountain',
		'Return the Kmart haul'
	],
	listName: [
		'Hardware run',
		'Weekend groceries',
		'Bunnings wishlist',
		'Hogwarts supply list',
		'Star Wars, in the right order',
		'Camping trip',
		'Barbie Dreamhouse upgrades',
		'Party supplies',
		'ABBA night supplies',
		'Bluey birthday party',
		'Christmas presents',
		'Pharmacy'
	],
	listItem: [
		'Oat milk',
		'Bin bags',
		'Tim Tams',
		'A Duff (kidding)',
		'Avocados (if they’re under $2)',
		'Lightbulbs',
		'Coffee. So much coffee',
		'A Furby (don’t judge)',
		'Toilet paper',
		'Vegemite',
		'Popcorn for movie night',
		'Snacks for the Friends rewatch'
	],
	noteTitle: [
		'Wifi',
		'Bin night',
		'Where the spare key lives',
		'Mario Kart house rules',
		'Landlord’s number',
		'How the TV remote works',
		'The streaming passwords',
		'Plant watering roster',
		'Spoiler-free zone'
	],
	noteBody: [
		'Network name and password',
		'Bins out Tuesday night, recycling every second week',
		'Under the third pot plant. Don’t tell anyone',
		'Hold the button for three seconds, then pray',
		'First rule of bin night: we always talk about bin night',
		'Blue shells are allowed. Sore losers aren’t'
	],
	post: [
		'Left dinner in the fridge',
		'Anyone keen for dumplings Friday?',
		'Who finished the milk?',
		'The plumber’s coming at 10',
		'Watched Titanic again. There was room on that door',
		'Running late, save me some pasta',
		'Friends marathon tonight, I’m making popcorn',
		'Bluey made me cry again',
		'Bought a new plant. His name is Kevin',
		'May the Force be with my sourdough',
		'Parcel’s on the doorstep',
		'Movie night? Mean Girls or Clueless?'
	],
	postcard: [
		'Greetings from our place!',
		'The figs are finally ripe',
		'Thinking of you. Dinner soon?',
		'Look what we found at the markets',
		'The cat says hi'
	],
	reply: [
		'Count me in',
		'Say something nice…',
		'Yes, chef!',
		'On my way',
		'That’s so fetch',
		'Absolutely not',
		'Perfect, I’ll grab it later',
		'As if!',
		'Save me a seat'
	],
	homeName: [
		'Our Place',
		'The Burrow',
		'Summer Bay',
		'Ramsay Street',
		'Central Perk',
		'The Bluey house',
		'Casa de Chaos',
		'The Treehouse',
		'The Shire',
		'The Bondi flat'
	],
	groupName: [
		'Bills and bits',
		'Groceries',
		'Bali trip',
		'The Hogwarts tuition fund',
		'Splendour weekend',
		'Streaming subscriptions',
		'Housewarming',
		'Christmas presents'
	],
	expense: [
		'Groceries',
		'Uber Eats, again',
		'Electricity bill',
		'Bunnings run',
		'Festival tickets',
		'Streaming',
		'Dumplings',
		'Pizza for movie night',
		'IKEA haul',
		'Mamma Mia! tickets (worth it)',
		'Pet food'
	]
} as const;

// Empty states --------------------------------------------------------------------------------

/** Search placeholders for the recipe library: the first line says what it searches. */
export const RECIPE_SEARCH = [
	'Search dishes or ingredients',
	'Chicken?',
	'Something with mushrooms?',
	'Pasta, obviously',
	'What’s in the fridge?',
	'Lentils?',
	'Winner winner, chicken dinner?',
	'Comfort food?'
];

export const RECIPE_TITLE = [
	'Nonna’s lasagne',
	'Friday night curry',
	'Mum’s famous meatloaf',
	'The good fried rice',
	'Hangover pasta',
	'Dad’s chilli'
];

export const EMPTY = {
	tasks: [
		'Nothing to do. Suspicious. Add the next chore above.',
		'All clear. Enjoy it while it lasts.',
		'Not a chore in sight. Add one above when it comes up.'
	],
	lists: [
		'No lists on the go. Start one above.',
		'Nothing to buy. Wallets everywhere rejoice.',
		'All clear. Start a list above when you need one.'
	],
	plans: ['Nothing planned yet.', 'The calendar’s wide open.', 'Nothing on. Yet.'],
	comingUpTitle: ['Nothing coming up', 'A wide-open week', 'Not a thing on'],
	comingUpAction: ['Make a plan', 'Fix that', 'Plan something'],
	/** Followed by a "Post an update" link. */
	feed: [
		'Quiet in here. Updates show up for everyone at home.',
		'Nothing yet. Leave the first note on the fridge.',
		'No posts yet. Someone has to go first.'
	],
	notes: [
		'Add the wifi password, bin nights, where the spare key lives. Everyone here can see them.',
		'The fridge door, but digital. Add the wifi, bin night, the spare key spot.'
	],
	points: ['Tick off a task to get on the board.', 'The board’s empty. First chore wins.'],
	pastLists: ['Finished lists will show up here.'],
	pastTasks: ['Ticked-off tasks will show up here.'],
	recipes: [
		'Nothing matches that.',
		'No luck. Try fewer filters?',
		'Nothing in the cookbook for that.'
	]
} as const;

// AI helpers ------------------------------------------------------------------------------------

/**
 * When an AI helper can't do it (no answer, a timeout, a blurry photo, not a recipe), the form
 * stays right there to fill by hand. The first line is the one the household asked for.
 */
/**
 * What an AI helper says as a wait drags on (AssistBox), after its own "Reading your recipe…".
 * `long` comes in after a few seconds, `escape` sits beside the button that lets you stop
 * waiting and type it in yourself. Honest about the wait, never blaming the person.
 */
export const AI_WAIT = {
	long: [
		'Still reading. Long ones take a moment…',
		'Getting there. Bear with me…',
		'Nearly got it. Hold that thought…'
	],
	escape: [
		'Taking ages, isn’t it? You can fill it in yourself.',
		'This one’s a slow burn. Skip it and type it in?',
		'Slower than a Sunday. Want to do it by hand?'
	],
	stop: 'I’ll do it myself',
	stopped: 'No worries. It’s all yours below.'
} as const;

export const AI_OOPS = [
	'Oops! I can’t work out a thing today! Enter it manually 👉👈',
	'Hmm, that one stumped me. Mind popping it in by hand? 👉👈',
	'My brain’s gone blank! Fill it in below and I’ll owe you one 👉👈'
] as const;

// Training --------------------------------------------------------------------------------------

/**
 * Training's words: a mate who's good at the gym, not a coach yelling. Encouraging without the
 * hype, never a comment on anyone's body, and quiet on rest days (rest is part of it).
 */
export const TRAINING = {
	/** Setup asks one thing a screen. */
	questions: {
		goal: ['What are we training for?', 'What’s the goal?', 'What are you after?'],
		days: ['Which days suit?', 'When can you get there?', 'Which days are gym days?'],
		time: ['How long have you got?', 'How long a session?'],
		gear: ['Where are you training?', 'What have you got to work with?'],
		experience: ['How long have you been lifting?', 'Where are you at?'],
		avoid: ['Anything to go easy on?', 'Anything we should work around?'],
		body: ['Track your body too?', 'Want to track the rest of you?']
	},
	avoid: [
		'Dodgy left knee',
		'Lower back, from moving the couch',
		'Shoulder, after that Bondi swim',
		'Wrists hate push-ups',
		'Nothing, I’m Wolverine'
	],
	/** "Plan it again": what should change. */
	change: [
		'More arms, obviously',
		'Shorter sessions',
		'Swap squats for leg press',
		'Less leg day, please',
		'Something Rocky would do'
	],
	/** While Claude plans a block (it takes a little while). */
	building: [
		'Chalking up…',
		'Reading your Hevy exercises…',
		'Balancing the week so legs don’t get skipped…',
		'Picking the big lifts…',
		'Setting weights from your last sessions…',
		'Racking the plates…'
	],
	rest: [
		'Rest day. The muscles do their growing now.',
		'Rest day. Couch, stretch, repeat.',
		'Day off. Recovery counts too.'
	],
	done: ['Done and dusted.', 'Nice work. Feet up.', 'Ticked off. Rocky would approve.'],
	noPlan: ['No plan yet. Let’s fix that.', 'No plan on the go.'],
	/** When the plan came from the standard split because Claude couldn't be reached. */
	standard: 'Claude couldn’t plan this one, so here’s a solid standard split. Try again any time.'
} as const;

/** Goals (features/goals), any time of year: never a New Year's resolution. About what's next; a missed week is never told off. */
export const GOALS = {
	why: 'Because I’ve wanted to for years',
	note: 'What helped? What got in the way?',
	treat: 'Go out for the good dumplings',
	/** When it's been hard to get to. The goal's the wrong size, never the person. */
	heavy: {
		title: 'Is this one still for you?',
		line: 'It’s been hard to get to lately. That happens. You could change it, rest it or let it go, and any of those is a good call.',
		cardTitle: 'Still for you?',
		card: 'Change, rest or let go.',
		letGo: 'Letting go isn’t failing. It makes room.'
	},
	/** The Daruma, tipped over seven times. */
	eight: 'Seven times down, eight times up. That’s the whole trick.',
	/** Today's first tile, for a few days around New Year. Goals are for any time, so it never says so. */
	invite: {
		title: 'Got a goal in mind?',
		line: 'One small step at a time',
		cta: 'Set a goal'
	},
	/** On Tasks and Plans without one. */
	row: { title: 'Set a goal', line: 'One small step at a time' },
	/** The first page, before there's a goal (GoalStart.svelte). */
	start: {
		title: 'Set your eyes on something',
		intro:
			'This is a Daruma, a good-luck doll from Japan. It comes with blank eyes, because filling them in is up to you.',
		steps: [
			{
				title: 'Say what you’re after',
				line: 'We’ll help you find one small step, and get whatever you need ready.'
			},
			{
				title: 'Paint the first eye',
				line: 'That’s you saying you mean it, and your goal begins. The blank one waits with you.'
			},
			{
				title: 'Get there, paint the second',
				line: 'However long it takes. Knock a Daruma over and it always gets back up.'
			}
		],
		/** Straight after letting one go. */
		again: {
			title: 'That one’s let go',
			intro:
				'Good on you for giving it a go. If there’s another you fancy, or a smaller version of the same one, start here. No rush.'
		},
		private: 'Just for you, unless you choose to share it.'
	}
} as const;

/** Editing one day of a repeating event from Apple Calendar. */
export const ONE_DAY_ONLY =
	'This repeats, and changes here are just for this day. To change them all, use Calendar.';

/** On a plan's page, when a newer change made in Calendar replaced one made here. */
export const CALENDAR_KEPT = {
	edit: 'This was changed here and in Calendar. Calendar’s change was newer, so that’s the one we kept.',
	delete: 'This was deleted here, then changed in Calendar, so it’s back.'
} as const;
