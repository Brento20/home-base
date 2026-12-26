import library from '#lib/features/recipes/library.json';
import { cookTitle, scaleIngredients, type Recipe } from '#lib/features/recipes/recipe.js';
import { puzzleDay } from '#lib/features/letterbox/game.js';
import type { Place } from '#lib/features/plans/place.js';
import type { PublicFields } from '#lib/features/friends/public-profile.js';
import { nextRecurringDate, type RecurringBill } from '#lib/features/expenses/recurring.js';
import { addDays, todayISO, zonedToInstant } from '#lib/time.js';
import type {
	CookDinner,
	AccountDetails,
	Expense,
	ExpenseGroup,
	Blocked,
	FeedPost,
	Friend,
	FriendRequest,
	HomeNote,
	NotePhoto,
	Household,
	Plan,
	Profile,
	Settlement,
	ShoppingList,
	Task
} from '#lib/types.js';

/**
 * In-memory household used when Supabase isn't configured yet.
 * It resets whenever the dev server restarts.
 */
export const sampleProfiles: Profile[] = [
	{
		id: 'sample-brenton',
		displayName: 'Brenton',
		initials: 'B',
		accentColour: '#e58440',
		avatarUrl: null
	},
	{
		id: 'sample-chris',
		displayName: 'Chris',
		initials: 'C',
		accentColour: '#d6dce2',
		avatarUrl: null
	}
];

/** The sample signed-in person's profile form. */
export const sampleAccount: AccountDetails = {
	email: 'brenton@example.com',
	firstName: 'Brenton',
	lastName: 'Weaver',
	nickname: 'Brenton',
	pronouns: 'he/him',
	dateOfBirth: '',
	avatarUrl: null,
	accentColour: '#e58440',
	bio: 'Makes a mean lasagne. Will water your plants.'
};

const [brenton, chris] = sampleProfiles;

export const sampleHousehold: Household = {
	id: 'sample-household',
	name: 'home base',
	members: sampleProfiles,
	ownerIds: [sampleProfiles[0].id, sampleProfiles[1].id]
};

export const sampleNotes: HomeNote[] = [
	{
		id: crypto.randomUUID(),
		title: 'Wifi',
		body: 'Network: homebase\nPassword: correct-horse-battery',
		isSecret: true,
		updatedAt: new Date().toISOString()
	},
	{
		id: crypto.randomUUID(),
		title: 'Bins',
		body: 'Red bin every Tuesday night. Yellow and green swap weeks.',
		isSecret: false,
		updatedAt: new Date().toISOString()
	},
	{
		id: crypto.randomUUID(),
		title: 'Plumber',
		body: 'Dave · 0412 345 678',
		isSecret: false,
		updatedAt: new Date().toISOString()
	},
	{
		id: crypto.randomUUID(),
		title: 'Agent',
		body: 'Priya at Harbour Realty · (02) 9555 0134',
		isSecret: false,
		updatedAt: new Date().toISOString()
	},
	{
		id: 'sample-note-lights',
		title: 'Smart lights',
		body: 'Scan to add one back to the app after a reset.',
		isSecret: false,
		updatedAt: new Date().toISOString()
	}
];

/** A made-up QR code (it scans to nothing), drawn as an SVG, for sample photos. */
function sampleQr(seed: number) {
	const size = 25;
	let state = seed;
	const next = () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
	const finder = (x: number, y: number) =>
		`<rect x="${x}" y="${y}" width="7" height="7"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
	let cells = '';
	for (let y = 0; y < size; y += 1) {
		for (let x = 0; x < size; x += 1) {
			const inFinder = (x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16);
			if (!inFinder && next() > 0.5) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
		}
	}
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 31 31" width="620" height="620" shape-rendering="crispEdges"><rect x="-3" y="-3" width="31" height="31" fill="#fff"/>${finder(0, 0)}${finder(18, 0)}${finder(0, 18)}${cells}</svg>`;
	return `data:image/svg+xml;base64,${btoa(svg)}`;
}

/** Sample note photos, by note id. */
export const sampleNotePhotos = new Map<string, NotePhoto[]>([
	[
		'sample-note-lights',
		[
			{ id: 'sample-photo-lounge', name: 'Lounge lamp', url: sampleQr(7) },
			{ id: 'sample-photo-bedroom', name: 'Bedroom', url: sampleQr(19) },
			{ id: 'sample-photo-hall', name: 'Hallway strip', url: sampleQr(42) }
		]
	]
]);

const today = todayISO();
const item = (name: string, checked: boolean, createdBy: string) => ({
	id: crypto.randomUUID(),
	name,
	checked,
	createdBy
});

export const sampleLists: ShoppingList[] = [
	{
		id: crypto.randomUUID(),
		name: 'Groceries',
		pinned: true,
		completedAt: null,
		items: [
			item('Limes', false, brenton.id),
			item('Sourdough', false, chris.id),
			item('Oat milk', true, chris.id)
		]
	},
	{
		id: crypto.randomUUID(),
		name: 'Hardware run',
		pinned: false,
		completedAt: null,
		items: [item('Picture hooks', false, brenton.id), item('Sandpaper', false, brenton.id)]
	},
	{
		id: crypto.randomUUID(),
		name: 'Party supplies',
		pinned: false,
		completedAt: zonedToInstant(addDays(today, -3), '15:20').toISOString(),
		items: [item('Ice', true, chris.id), item('Candles', true, brenton.id)]
	}
];

const task = (
	title: string,
	assigneeId: string | null,
	dueOn: string | null,
	repeat: Task['repeat'] = 'none'
): Task => ({
	id: crypto.randomUUID(),
	title,
	notes: '',
	assigneeId,
	dueOn,
	repeat,
	completedAt: null,
	completedBy: null,
	createdBy: brenton.id,
	dueTime: null,
	recipeId: null,
	servings: null,
	recipe: null,
	workout: null
});

export const sampleTasks: Task[] = [
	{ ...task('Put the bins out', brenton.id, today, 'weekly'), remindAt: '18:00' },
	task('Pick up groceries', chris.id, today),
	task('Vacuum the lounge', null, addDays(today, 2), 'weekly'),
	task('Book the car service', null, addDays(today, 3)),
	task('Water the herbs', chris.id, null),
	{
		...task('Change the bed sheets', chris.id, addDays(today, -1), 'weekly'),
		completedAt: zonedToInstant(addDays(today, -1), '10:05').toISOString(),
		completedBy: chris.id
	},
	// The long lunch's reply reminder, made when the invite was read, and done.
	{
		...task('Reply about Long lunch at The Terrace', brenton.id, addDays(today, 1)),
		completedAt: zonedToInstant(addDays(today, -1), '20:15').toISOString(),
		completedBy: brenton.id,
		planId: 'sample-plan-invite'
	}
];

// Plan dinner ---------------------------------------------------------------------------------

const libraryRecipe = (id: string) =>
	(library as Omit<Recipe, 'custom'>[]).find((r) => r.id === id)!;

const dinner = (
	recipeId: string,
	cook: string,
	dayOffset: number,
	time: string | null
): CookDinner => {
	const recipe = libraryRecipe(recipeId);
	return {
		...task(cookTitle(recipe.title), cook, addDays(today, dayOffset)),
		dueTime: time,
		recipeId,
		servings: 2,
		recipe: {
			title: recipe.title,
			servings: 2,
			ingredients: scaleIngredients(recipe, 2),
			steps: recipe.steps
		}
	};
};

// Last night's biryani (cooked, so Plan dinner asks how it was) and tonight's bolognese.
sampleTasks.push(
	{
		...dinner('recipe_037', chris.id, -1, '18:30'),
		completedAt: zonedToInstant(addDays(today, -1), '19:40').toISOString(),
		completedBy: chris.id
	},
	dinner('recipe_008', brenton.id, 0, '18:30'),
	// Thursday's tray bake: shares garlic, carrot and oregano with tonight's, for Shop for dinners.
	dinner('recipe_002', chris.id, 2, '18:30')
);

/** Recipes added at home (the library itself ships with the app). */
export const sampleHomeRecipes: Recipe[] = [];

/** Recipe photos added in sample mode: recipe id → data URL. */
export const sampleRecipePhotos = new Map<string, string>();

export const sampleRatings: { recipeId: string; profileId: string; stars: number }[] = [
	{ recipeId: 'recipe_008', profileId: brenton.id, stars: 5 },
	{ recipeId: 'recipe_008', profileId: chris.id, stars: 4 },
	{ recipeId: 'recipe_037', profileId: chris.id, stars: 5 }
];

/** Who's keen to try what (Plan dinner's Keen to try shelf), the earliest first. */
export const sampleInterests: { recipeId: string; profileId: string }[] = [
	{ recipeId: 'recipe_031', profileId: chris.id },
	{ recipeId: 'recipe_031', profileId: brenton.id },
	{ recipeId: 'recipe_028', profileId: chris.id },
	{ recipeId: 'recipe_034', profileId: brenton.id }
];

/** `${taskId}:${profileId}` for each "How was it?" answered. */
export const sampleCheckins = new Set<string>();

/** What the sample home always has in the pantry (Shop for dinners starts these unticked). */
export const samplePantry = new Set<string>(['olive oil']);

const plan = (
	title: string,
	dayOffset: number,
	time: string | null,
	notes = '',
	location = ''
): Plan => {
	const date = addDays(today, dayOffset);
	return {
		id: crypto.randomUUID(),
		title,
		notes,
		location,
		startsAt: zonedToInstant(date, time ?? '00:00').toISOString(),
		endsAt: null,
		allDay: time === null
	};
};

export const samplePlans: Plan[] = [
	plan('Dinner at home', 0, '19:00', 'Brenton’s cooking'),
	{
		...plan('Saturday markets', 4, '09:00', '', 'Carriageworks'),
		vibe: 'chill',
		place: {
			name: 'Carriageworks Farmers Market',
			address: '245 Wilson St, Eveleigh NSW 2015',
			phone: null,
			website: 'https://example.com/carriageworks',
			menu: null,
			hours: [{ day: 6, opens: '08:00', closes: '13:00' }],
			source: 'example.com',
			point: { latitude: -33.8939, longitude: 151.1916 }
		}
	},
	// A surprise you're planning for Chris: you see it all; Chris sees "Surprise" and the hint.
	{ ...plan('Surprise', 9, null, 'Keep the evening free'), id: 'sample-plan-birthday' },
	// One Chris planned for you, and its time has come: you see "It's time" and unwrap it.
	{ ...plan('Surprise', 11, '19:30', 'Wear something nice'), id: 'sample-plan-booking' },
	// One day of a repeating event brought in from Apple Calendar (src/lib/features/calendar):
	// a day is changed here, the whole series in Calendar.
	// Yesterday, so it leaves Today and the upcoming list as they were.
	{
		...plan('Pilates', -1, '07:00', '', 'Studio on Crown'),
		id: 'sample-plan-calendar',
		calendar: {
			name: 'Chris & Brenton',
			colour: '#1BADF8',
			onlyYou: false,
			repeats: true,
			homeBase: false
		}
	},
	// One brought in from the shared calendar: changed here or in Calendar.
	{
		...plan('Haircut', -2, '09:00', '', 'Irfan Hair Design'),
		id: 'sample-plan-calendar-single',
		calendar: {
			name: 'Chris & Brenton',
			colour: '#1BADF8',
			onlyYou: false,
			repeats: false,
			homeBase: false,
			// Changed here, then in Calendar: Calendar's was newer.
			replaced: 'edit'
		}
	},
	// From a calendar marked Only me: seen by its owner alone, never shared.
	{
		...plan('Work offsite', -3, '10:00', '', ''),
		id: 'sample-plan-calendar-private',
		calendar: { name: 'Work', colour: '#CC73E1', onlyYou: true, repeats: false, homeBase: false }
	},
	// Sam's home invited this one, and an earlier one everyone went to.
	{
		...plan(
			'Long lunch at The Terrace',
			3,
			'13:00',
			'Bring a salad. Figs provided.',
			'The Terrace'
		),
		id: 'sample-plan-invite',
		invitedBy: { name: 'Sam', home: 'The Terrace' },
		vibe: 'party'
	},
	{
		...plan('Trivia night', -2, '19:30', '', 'The Lord Nelson'),
		id: 'sample-plan-trivia',
		invitedBy: { name: 'Sam', home: 'The Terrace' }
	}
];

/** People in Sam's home, The Terrace, for plans with guests in sample mode. */
export const sampleTerrace = [
	{ id: 'sample-sam', name: 'Sam', initials: 'S', colour: '#8fb7a5' },
	{ id: 'sample-alex', name: 'Alex', initials: 'A', colour: '#c79ad6' },
	{ id: 'sample-jo', name: 'Jo', initials: 'J', colour: '#e3b75c' }
];

/** Friend requests in sample mode: Jo from The Terrace has asked you. */
export const sampleFriendRequests: FriendRequest[] = [
	{
		id: 'sample-jo',
		name: 'Jo',
		initials: 'J',
		colour: '#e3b75c',
		homeName: 'The Terrace',
		incoming: true,
		createdAt: new Date(Date.now() - 2 * 3_600_000).toISOString()
	}
];

/** Friend codes in sample mode: yours, and Alex's to try. */
export const sampleFriendCodes: Record<string, string> = {
	'sample-brenton': 'FIG-42Q',
	'sample-alex': 'ALX-7KP'
};

/** Homes invited to each sample plan, and everyone's answers ("plan:person" → answer). */
export const sampleGuestHomes: Record<string, string[]> = {
	'sample-plan-invite': ['home base'],
	'sample-plan-trivia': ['home base']
};
export const sampleResponses = new Map<string, 'going' | 'not_going'>([
	['sample-plan-invite:sample-sam', 'going'],
	['sample-plan-trivia:sample-sam', 'going'],
	['sample-plan-trivia:sample-alex', 'going'],
	['sample-plan-trivia:sample-brenton', 'going'],
	['sample-plan-trivia:sample-chris', 'not_going']
]);

/** Sample surprises (src/lib/features/plans/plans.server.ts): who's planning, and the secret. */
export interface SampleSurprise {
	by: string;
	revealAt: string | null;
	revealedAt: string | null;
	unwrappedBy: string[];
	secret: {
		title: string;
		location: string;
		notes: string;
		vibe: Plan['vibe'];
		link: Plan['link'];
		place?: Plan['place'];
	} | null;
}

const surpriseStart = (id: string) => samplePlans.find((entry) => entry.id === id)!.startsAt;

export const sampleSurprises = new Map<string, SampleSurprise>([
	[
		'sample-plan-birthday',
		{
			by: brenton.id,
			// An all-day surprise reveals itself at 8 that morning.
			revealAt: new Date(
				new Date(surpriseStart('sample-plan-birthday')).getTime() + 8 * 3_600_000
			).toISOString(),
			revealedAt: null,
			unwrappedBy: [],
			secret: {
				title: 'Chris’s birthday',
				location: 'The Oyster Room, Surry Hills',
				notes: 'Window table at 7. Cake picked up at 4.',
				vibe: 'celebrate',
				link: { url: 'https://example.com/oyster-room/booking', title: 'Booking for 2 at 7pm' },
				place: {
					name: 'The Oyster Room',
					address: '12 Crown St, Surry Hills NSW 2010',
					phone: '(02) 9000 1234',
					website: 'https://example.com/oyster-room',
					menu: 'https://example.com/oyster-room/menu',
					hours: [1, 2, 3, 4, 5, 6].map((day) => ({ day, opens: '17:30', closes: '23:00' })),
					source: 'example.com'
				}
			}
		}
	],
	[
		'sample-plan-booking',
		{
			by: chris.id,
			// Its time has come: it's waiting to be unwrapped.
			revealAt: new Date(Date.now() - 3_600_000).toISOString(),
			revealedAt: null,
			unwrappedBy: [],
			secret: {
				title: 'Dinner at Firedoor',
				location: 'Firedoor, Surry Hills',
				notes: 'Table for 2. The chef’s menu.',
				vibe: 'date',
				link: { url: 'https://example.com/firedoor/booking', title: 'Booking for 2 at 7:30pm' }
			}
		}
	]
]);

/** Places "found online" in sample mode, by what was searched (placeKey). */
const oysterRoom: Place = {
	name: 'The Oyster Room',
	address: '12 Crown St, Surry Hills NSW 2010',
	phone: '(02) 9000 1234',
	website: 'https://example.com/oyster-room',
	menu: 'https://example.com/oyster-room/menu',
	hours: [1, 2, 3, 4, 5, 6].map((day) => ({ day, opens: '17:30', closes: '23:00' })),
	source: 'example.com'
};
const carriageworks: Place = {
	name: 'Carriageworks Farmers Market',
	address: '245 Wilson St, Eveleigh NSW 2015',
	phone: null,
	website: 'https://example.com/carriageworks',
	menu: null,
	hours: [{ day: 6, opens: '08:00', closes: '13:00' }],
	source: 'example.com'
};
export const samplePlaces: Record<string, Place> = {
	'the oyster room': oysterRoom,
	'the oyster room surry hills': oysterRoom,
	carriageworks: carriageworks,
	'carriageworks eveleigh': carriageworks
};

/** Plan photos in sample mode, as data URLs. */
export const samplePlanPhotos = new Map<string, string>();

/** Who's bringing what to Sam's long lunch. */
export const sampleBringItems = [
	{
		id: 'sample-bring-ice',
		planId: 'sample-plan-invite',
		label: 'Ice',
		claimedBy: 'sample-sam',
		addedBy: brenton.id
	},
	{
		id: 'sample-bring-dessert',
		planId: 'sample-plan-invite',
		label: 'Dessert',
		claimedBy: chris.id,
		addedBy: chris.id
	},
	{
		id: 'sample-bring-snags',
		planId: 'sample-plan-invite',
		label: 'Sausages and buns',
		claimedBy: brenton.id,
		addedBy: brenton.id
	},
	{
		id: 'sample-bring-salad',
		planId: 'sample-plan-invite',
		label: 'A salad',
		claimedBy: null as string | null,
		addedBy: brenton.id
	},
	{
		id: 'sample-bring-drinks',
		planId: 'sample-plan-invite',
		label: 'Drinks',
		claimedBy: null as string | null,
		addedBy: chris.id
	}
] as {
	id: string;
	planId: string;
	label: string;
	claimedBy: string | null;
	addedBy: string | null;
}[];

/** Calendar events already imported in sample mode, so a second import adds nothing. */
export const sampleImportedUids = new Set<string>();

/**
 * Two expense groups with about three months of history, so balances and reports have something
 * to show. Dates are relative to today.
 */
export const sampleExpenseGroups: ExpenseGroup[] = [
	{ id: 'sample-group-place', name: 'Our Place', memberIds: [brenton.id, chris.id] },
	{ id: 'sample-group-car', name: 'Car', memberIds: [brenton.id, chris.id] },
	{ id: 'sample-group-mine', name: 'My spending', memberIds: [brenton.id], personal: true }
];

const halves = (amountCents: number) => [
	{ profileId: brenton.id, owedCents: Math.ceil(amountCents / 2), input: null },
	{ profileId: chris.id, owedCents: Math.floor(amountCents / 2), input: null }
];

const sampleExpense = (
	groupId: string,
	daysAgo: number,
	description: string,
	amountCents: number,
	category: Expense['category'],
	paidBy: string
): Expense => ({
	id: crypto.randomUUID(),
	groupId,
	description,
	amountCents,
	paidBy,
	spentOn: addDays(today, -daysAgo),
	category,
	splitMethod: 'equal',
	shares: halves(amountCents),
	createdAt: zonedToInstant(addDays(today, -daysAgo), '12:00').toISOString()
});

const place = 'sample-group-place';
const car = 'sample-group-car';

/** Brenton's own spending: his alone, so no halves. */
const mine = (
	daysAgo: number,
	description: string,
	amountCents: number,
	category: Expense['category']
): Expense => ({
	...sampleExpense('sample-group-mine', daysAgo, description, amountCents, category, brenton.id),
	shares: [{ profileId: brenton.id, owedCents: amountCents, input: null }]
});

/** The sample home's internet, split in half and added each month (see sampleExpenses' Internet). */
export const sampleRecurring: RecurringBill[] = [
	{
		id: 'sample-recurring-internet',
		groupId: 'sample-group-place',
		description: 'Internet',
		amountCents: 4000,
		paidBy: chris.id,
		category: 'internet',
		splitMethod: 'equal',
		shares: halves(4000),
		frequency: 'monthly',
		startOn: addDays(today, -3),
		addedCount: 1,
		nextOn: nextRecurringDate(addDays(today, -3), 'monthly', 1),
		paused: false
	}
];

export const sampleExpenses: Expense[] = [
	sampleExpense(place, 1, 'Groceries', 12000, 'groceries', brenton.id),
	{
		...sampleExpense(place, 3, 'Internet', 4000, 'internet', chris.id),
		recurringId: 'sample-recurring-internet'
	},
	sampleExpense(place, 6, 'Dumplings', 6400, 'eating_out', brenton.id),
	sampleExpense(place, 9, 'Groceries', 9850, 'groceries', chris.id),
	sampleExpense(place, 12, 'Rent', 180000, 'rent', brenton.id),
	sampleExpense(place, 15, 'Electricity', 21460, 'utilities', chris.id),
	sampleExpense(place, 19, 'Cleaning supplies', 3890, 'household', brenton.id),
	sampleExpense(place, 24, 'Concert tickets', 15800, 'events', chris.id),
	sampleExpense(place, 31, 'Groceries', 14320, 'groceries', brenton.id),
	sampleExpense(place, 34, 'Internet', 4000, 'internet', chris.id),
	sampleExpense(place, 42, 'Rent', 180000, 'rent', brenton.id),
	sampleExpense(place, 45, 'Groceries', 8760, 'groceries', chris.id),
	sampleExpense(place, 50, 'Pizza night', 5200, 'eating_out', chris.id),
	sampleExpense(place, 58, 'Groceries', 11240, 'groceries', brenton.id),
	sampleExpense(place, 64, 'Internet', 4000, 'internet', chris.id),
	sampleExpense(place, 72, 'Rent', 180000, 'rent', brenton.id),
	sampleExpense(place, 77, 'Gas bill', 9630, 'utilities', chris.id),
	sampleExpense(place, 83, 'Groceries', 10450, 'groceries', brenton.id),
	sampleExpense(car, 5, 'Petrol', 8200, 'transport', chris.id),
	sampleExpense(car, 26, 'Rego', 41200, 'transport', brenton.id),
	sampleExpense(car, 48, 'Petrol', 7650, 'transport', brenton.id),
	...[
		mine(1, 'Coffee', 550, 'eating_out'),
		{ ...mine(2, 'Officeworks: printer ink', 8495, 'other'), id: 'sample-expense-ink' },
		mine(4, 'Lunch with Sam', 3400, 'eating_out'),
		{ ...mine(8, 'Phone bill', 6500, 'utilities'), id: 'sample-expense-phone' },
		mine(9, 'Haircut', 4500, 'other'),
		mine(13, 'Opal top-up', 5000, 'transport'),
		mine(16, 'Coffee', 550, 'eating_out'),
		mine(22, 'Gym', 3600, 'other'),
		mine(30, 'Opal top-up', 5000, 'transport'),
		mine(38, 'Phone bill', 6500, 'utilities')
	].map((expense) =>
		expense.id === 'sample-expense-ink'
			? { ...expense, receiptPath: 'sample-group-mine/sample-receipt-ink.svg' }
			: expense
	)
];

/** Receipts kept in sample mode, by path (receipt-files.server.ts). */
export const sampleReceiptFiles = new Map<string, { bytes: Uint8Array; type: string }>([
	[
		'sample-group-mine/sample-receipt-ink.svg',
		{
			type: 'image/svg+xml',
			bytes: new TextEncoder().encode(
				`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="560" viewBox="0 0 360 560"><rect width="360" height="560" fill="#fbfaf7"/><g font-family="Courier, monospace" fill="#222" font-size="18"><text x="180" y="60" text-anchor="middle" font-size="24" font-weight="bold">OFFICEWORKS</text><text x="180" y="88" text-anchor="middle" font-size="14">Sample receipt</text><text x="30" y="160">Ink cartridge x2</text><text x="330" y="160" text-anchor="end">84.95</text><line x1="30" y1="200" x2="330" y2="200" stroke="#222" stroke-dasharray="4 4"/><text x="30" y="236" font-weight="bold">TOTAL</text><text x="330" y="236" text-anchor="end" font-weight="bold">$84.95</text><text x="30" y="270" font-size="14">GST included 7.72</text></g></svg>`
			)
		}
	]
]);

/** Work marks in sample mode: expense id → how much of it was for work (work.server.ts). */
export const sampleWorkMarks = new Map<string, number>([
	['sample-expense-ink', 100],
	['sample-expense-phone', 40]
]);

const sampleSettlement = (
	groupId: string,
	daysAgo: number,
	paidBy: string,
	paidTo: string,
	amountCents: number
): Settlement => ({
	id: crypto.randomUUID(),
	groupId,
	paidBy,
	paidTo,
	amountCents,
	paidOn: addDays(today, -daysAgo),
	createdAt: zonedToInstant(addDays(today, -daysAgo), '18:00').toISOString()
});

export const sampleSettlements: Settlement[] = [
	sampleSettlement(place, 10, chris.id, brenton.id, 80000),
	sampleSettlement(place, 40, chris.id, brenton.id, 85000)
];

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

// A stand-in for a photo, drawn rather than shipped, so sample mode has a photo post to lay out.
const samplePhoto = `data:image/svg+xml,${encodeURIComponent(
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2f22"/><stop offset="1" stop-color="#1c1411"/></linearGradient><radialGradient id="g" cx=".5" cy=".42" r=".5"><stop offset="0" stop-color="#ffd59a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd59a" stop-opacity="0"/></radialGradient></defs><rect width="400" height="300" fill="url(#w)"/><circle cx="200" cy="126" r="120" fill="url(#g)"/><path d="M150 140h100l-22-62h-56z" fill="#f2c48d"/><rect x="196" y="140" width="8" height="96" fill="#2a1d17"/><ellipse cx="200" cy="240" rx="46" ry="9" fill="#2a1d17"/><rect y="250" width="400" height="50" fill="#120d0b"/></svg>`
)}`;

/** The home feed in sample mode: newest last here, sorted when listed. */
export const sampleFeedPosts: FeedPost[] = [
	{
		id: 'sample-post-lamp',
		authorId: chris.id,
		body: 'Found a lamp for the reading corner. Thoughts?',
		photoUrl: samplePhoto,
		createdAt: minutesAgo(60 * 26),
		reactions: [{ profileId: brenton.id, reaction: 'heart' }],
		replies: [
			{
				id: 'sample-reply-lamp',
				authorId: brenton.id,
				body: 'Love it. Goes with the rug too.',
				createdAt: minutesAgo(60 * 25)
			}
		],
		plans: []
	},
	{
		id: 'sample-post-pasta',
		authorId: brenton.id,
		body: 'Made extra pasta. There’s a container for you in the fridge.',
		photoUrl: null,
		createdAt: minutesAgo(130),
		reactions: [{ profileId: chris.id, reaction: 'heart' }],
		replies: [
			{
				id: 'sample-reply-pasta',
				authorId: chris.id,
				body: 'Perfect, I’ll grab it after training.',
				createdAt: minutesAgo(118)
			}
		],
		plans: []
	},
	{
		id: 'sample-post-dumplings',
		authorId: brenton.id,
		body: 'Anyone keen for dumplings Friday?',
		photoUrl: null,
		createdAt: minutesAgo(25),
		reactions: [{ profileId: chris.id, reaction: 'thumbs_up' }],
		replies: [],
		plans: []
	},
	{
		id: 'sample-post-plumber',
		authorId: chris.id,
		body: 'Plumber’s booked for Thursday morning. I’ll work from home.',
		photoUrl: null,
		createdAt: minutesAgo(60 * 24 * 3),
		reactions: [],
		replies: [],
		plans: []
	},
	{
		id: 'sample-post-plant',
		authorId: brenton.id,
		body: 'The fiddle leaf has a new leaf. We’re basically farmers now.',
		photoUrl: null,
		createdAt: minutesAgo(60 * 24 * 4),
		reactions: [],
		replies: [],
		plans: []
	},
	{
		id: 'sample-post-wifi',
		authorId: chris.id,
		body: 'Wi-Fi was down for an hour. Restarted the router, all good.',
		photoUrl: null,
		createdAt: minutesAgo(60 * 24 * 5),
		reactions: [],
		replies: [],
		plans: []
	},
	{
		id: 'sample-post-bins',
		authorId: brenton.id,
		body: 'Council collects the green bin on Monday this week (public holiday).',
		photoUrl: null,
		createdAt: minutesAgo(60 * 24 * 7),
		reactions: [],
		replies: [],
		plans: []
	},
	{
		id: 'sample-post-movie',
		authorId: chris.id,
		body: 'Movie night Saturday? I’ll do popcorn.',
		photoUrl: null,
		createdAt: minutesAgo(60 * 24 * 9),
		reactions: [],
		replies: [],
		plans: []
	}
];

// Friends, postcards and blocks: one friend in another home, who has sent a postcard.

export const sampleFriends: Friend[] = [
	{
		id: 'sample-sam',
		name: 'Sam',
		initials: 'S',
		colour: '#8fb7a5',
		avatarUrl: null,
		bio: 'Fig tree custodian. Always up for a long lunch.',
		homeName: 'The Terrace',
		friendsSince: new Date(Date.now() - 40 * 86_400_000).toISOString()
	}
];

export const sampleBlocked: Blocked[] = [];

/**
 * Letterbox in sample mode: the day's words (made up from the date, letterbox.server.ts) and
 * everyone's plays, keyed "<person>:<day>". Chris has played today and shared it; Sam has played
 * and kept it to himself; you've a few days in a row behind you.
 */
const letterboxToday = puzzleDay();
const daysAgo = (count: number) => {
	const date = new Date(`${letterboxToday}T12:00:00Z`);
	date.setUTCDate(date.getUTCDate() - count);
	return date.toISOString().slice(0, 10);
};
interface SamplePlay {
	profile_id: string;
	day: string;
	guesses: string[];
	marks: string[];
	solved: boolean;
	finished_at: string | null;
	hint: 'clue' | 'letter' | null;
	revealed: number | null;
	shared_at: string | null;
}
const samplePlay = (
	profile: string,
	day: string,
	marks: string[],
	shared: boolean,
	hint: 'clue' | 'letter' | null = null
): SamplePlay => ({
	profile_id: profile,
	day,
	guesses: marks.map(() => 'xxxxx'),
	marks,
	solved: marks.at(-1) === 'ccccc',
	finished_at: new Date(`${day}T00:30:00Z`).toISOString(),
	hint,
	revealed: null,
	shared_at: shared ? new Date(`${day}T00:31:00Z`).toISOString() : null
});
export const sampleLetterbox = {
	days: new Map<string, { day: string; number: number; word: string; clue: string | null }>(),
	plays: new Map<string, SamplePlay>(
		[
			samplePlay('sample-chris', letterboxToday, ['aapaa', 'ccpac', 'ccccc'], true),
			samplePlay('sample-sam', letterboxToday, ['apaaa', 'ccapa', 'cccac', 'ccccc'], false),
			samplePlay('sample-brenton', daysAgo(1), ['aaapa', 'cacap', 'ccccc'], false),
			samplePlay('sample-brenton', daysAgo(2), ['apaaa', 'capac', 'cccac', 'ccccc'], true),
			samplePlay('sample-brenton', daysAgo(3), ['aaaaa', 'papaa', 'ccpaa', 'cccca', 'ccccc'], false)
		].map((play) => [`${play.profile_id}:${play.day}`, play])
	)
};

export const samplePostcards: FeedPost[] = [
	{
		id: 'sample-postcard-binchicken',
		authorId: null,
		body: 'Pigeons got the baguette. Still beat you.',
		photoUrl: null,
		createdAt: new Date(Date.now() - 40 * 60_000).toISOString(),
		reactions: [],
		replies: [],
		plans: [],
		postcard: {
			profileId: 'sample-sam',
			toProfileId: 'sample-brenton',
			name: 'Sam',
			initials: 'S',
			colour: '#8fb7a5',
			home: 'The Terrace',
			// How your goes went is filled in as it's read (postcards.server.ts).
			binchicken: {
				date: letterboxToday,
				place: 'paris',
				dollars: 96,
				best: { dollars: 41, kinds: ['prawn', 'pie', 'chips', 'roll'] },
				answer: null
			}
		}
	},
	{
		id: 'sample-postcard-baoyu',
		authorId: null,
		body: 'Forty-two flips and a plum blossom. Your move.',
		photoUrl: null,
		createdAt: new Date(Date.now() - 50 * 60_000).toISOString(),
		reactions: [],
		replies: [],
		plans: [],
		postcard: {
			profileId: 'sample-sam',
			toProfileId: 'sample-brenton',
			name: 'Sam',
			initials: 'S',
			colour: '#8fb7a5',
			home: 'The Terrace',
			// The tile's names and your own flips are filled in as it's read (postcards.server.ts).
			baoyu: {
				gameDate: letterboxToday,
				tileId: 'flower-plum-blossom',
				english: '',
				chinese: '',
				kind: 'new',
				flips: 42,
				mine: null
			}
		}
	},
	{
		id: 'sample-postcard-letterbox',
		authorId: null,
		body: 'Four. Beat that.',
		photoUrl: null,
		createdAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
		reactions: [],
		replies: [],
		plans: [],
		postcard: {
			profileId: 'sample-sam',
			toProfileId: 'sample-brenton',
			name: 'Sam',
			initials: 'S',
			colour: '#8fb7a5',
			home: 'The Terrace',
			letterbox: {
				number: Math.round((Date.parse(letterboxToday) - Date.parse('2026-11-30')) / 86_400_000),
				day: letterboxToday,
				marks: ['apaaa', 'ccapa', 'cccac', 'ccccc'],
				solved: true,
				hint: false,
				mine: null
			}
		}
	},
	{
		id: 'sample-postcard-1',
		authorId: null,
		body: 'Greetings from The Terrace! The figs are finally ripe. Come grab a bag this weekend.',
		photoUrl: null,
		createdAt: new Date(Date.now() - 5 * 3_600_000).toISOString(),
		reactions: [],
		replies: [],
		plans: [],
		postcard: {
			profileId: 'sample-sam',
			toProfileId: 'sample-brenton',
			name: 'Sam',
			initials: 'S',
			colour: '#8fb7a5',
			home: 'The Terrace'
		}
	}
];

/** Postcards this home has sent (in sample mode they go nowhere, but show on profiles). */
export const sampleSentPostcards: FeedPost[] = [
	{
		id: 'sample-postcard-sent-1',
		authorId: null,
		body: 'Thanks for lunch! Bringing the good olive oil next time.',
		photoUrl: null,
		createdAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
		reactions: [{ profileId: 'sample-sam', reaction: 'heart', name: 'Sam' }],
		replies: [
			{
				id: 'sample-postcard-reply-1',
				authorId: 'sample-sam',
				body: 'Any time. Bring Chris too!',
				createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
				author: { name: 'Sam', initials: 'S', colour: '#8fb7a5' }
			}
		],
		plans: [],
		postcard: {
			profileId: 'sample-brenton',
			toProfileId: 'sample-sam',
			name: 'Brenton',
			initials: 'B',
			colour: '#e58440',
			home: 'home base'
		}
	}
];

/** Public profile answers in sample mode, by person. */
export const samplePublicFields: Record<string, PublicFields> = {
	'sample-brenton': {
		suburb: 'Marrickville',
		knownFor: 'A mean lasagne',
		happyTo: 'Water your plants',
		localSpot: '',
		askMeAbout: 'Squarespace, sourdough'
	},
	'sample-sam': {
		suburb: 'Newtown',
		knownFor: 'Fig jam',
		happyTo: 'Lend a ladder',
		localSpot: 'The Terrace garden',
		askMeAbout: 'Bees'
	},
	'sample-jo': {
		suburb: 'Enmore',
		knownFor: 'Lemon tart',
		happyTo: 'Feed your cat',
		localSpot: 'Enmore Theatre',
		askMeAbout: 'Gigs'
	},
	'sample-alex': {
		suburb: 'Newtown',
		knownFor: 'Pub trivia',
		happyTo: '',
		localSpot: 'The Lord Nelson',
		askMeAbout: 'Board games'
	}
};
