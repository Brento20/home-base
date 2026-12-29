/**
 * The feature map: every page in the app and every setting, and how you get to each. The
 * redesign moves things around; this list is what has to survive it. `reachability.spec.ts`
 * checks it against the app: every page file is listed here (and nothing here is missing a file),
 * every `link` page can still be reached by following links from the five tabs, every `redirect`
 * still lands where it says, and every setting still shows on its page.
 *
 * When something moves, change its row here in the same commit. Removing a row needs a reason in
 * `note` and the owner's OK: the point is that nothing disappears by accident.
 *
 * reach:
 * - link: reachable by tapping from the tabs, as the app is in sample mode.
 * - after: reachable by tapping, but only after setting something up (`note` says what). The
 *   spec sets up Hevy and a training plan itself; the others are checked by opening them.
 * - direct: opened from outside the app (a link someone sends, an email, signed out).
 * - redirect: an old address, kept so bookmarks and old links still work (`to`).
 */

export type Reach = 'link' | 'after' | 'direct' | 'redirect';

export interface MapPage {
	route: string;
	area: Area;
	name: string;
	reach: Reach;
	note?: string;
	to?: string;
}

export type Area =
	| 'Today'
	| 'Plans'
	| 'Lists'
	| 'Money'
	| 'Home'
	| 'Training'
	| 'You'
	| 'Signed out and setup'
	| 'Shared links'
	| 'Help';

export const PAGES: MapPage[] = [
	// Today
	{ route: '/', area: 'Today', name: 'Today', reach: 'link' },
	{ route: '/points', area: 'Today', name: 'Points and the week’s scores', reach: 'link' },
	{ route: '/games/letterbox', area: 'Today', name: 'Letterbox, today’s word', reach: 'link' },
	{
		route: '/games/letterbox/stats',
		area: 'Home',
		name: 'Letterbox stats: days in a row, tries, this week',
		reach: 'link'
	},
	{
		route: '/games/baoyu',
		area: 'Home',
		name: 'Mahjong, today’s game and the jade cabinet',
		reach: 'link'
	},
	{
		route: '/games/mahjong',
		area: 'Home',
		name: 'Old address: the game, before it was called Baoyu',
		reach: 'redirect',
		to: '/games/baoyu'
	},
	{
		route: '/games/baoyu/cabinet',
		area: 'Home',
		name: 'The Jade Cabinet: your 42 treasures',
		reach: 'link'
	},
	{
		route: '/games/baoyu/cabinet/[id]',
		area: 'Home',
		name: 'A treasure’s story, from the Jade Cabinet',
		reach: 'after',
		note: 'Opens once a treasure has been collected and turned over; before that it stays closed'
	},
	{
		route: '/games/bin-chicken',
		area: 'Home',
		name: 'Bin Chicken: today’s picnic, three goes a day, and the stamp album',
		reach: 'link'
	},
	{
		route: '/games/bin-chicken/[postcard]',
		area: 'Feed',
		name: 'Bin Chicken: three goes at a friend’s picnic, from their challenge postcard',
		reach: 'after'
	},
	{ route: '/feed/new', area: 'Today', name: 'Post an update', reach: 'link' },
	{ route: '/feed/[id]', area: 'Today', name: 'A post and its replies', reach: 'link' },
	{ route: '/dinner', area: 'Today', name: 'Dinner: plan this week’s dinners', reach: 'link' },
	{ route: '/dinner/new', area: 'Today', name: 'New recipe', reach: 'link' },
	{ route: '/dinner/[id]', area: 'Today', name: 'A recipe', reach: 'link' },
	{
		route: '/dinner/[id]/edit',
		area: 'Today',
		name: 'Edit a recipe',
		reach: 'after',
		note: 'Only for recipes you added yourself'
	},
	{
		route: '/dinner/cook/[taskId]',
		area: 'Today',
		name: 'Cooking a planned dinner',
		reach: 'link'
	},

	// Plans
	{ route: '/plans', area: 'Plans', name: 'Plans: list and calendar', reach: 'link' },
	{ route: '/plans/new', area: 'Plans', name: 'New plan', reach: 'link' },
	{ route: '/plans/[id]', area: 'Plans', name: 'A plan', reach: 'link' },
	{ route: '/plans/[id]/edit', area: 'Plans', name: 'Edit a plan', reach: 'link' },
	{
		route: '/plans/import',
		area: 'Plans',
		name: 'Import plans from a calendar file',
		reach: 'after',
		note: 'Linked from Preferences › Apple Calendar once a calendar is connected'
	},

	// Lists
	{ route: '/lists', area: 'Lists', name: 'Lists', reach: 'link' },
	{ route: '/lists/[id]', area: 'Lists', name: 'A list', reach: 'link' },
	{ route: '/lists/dinners', area: 'Lists', name: 'Shop for this week’s dinners', reach: 'link' },
	{ route: '/lists/past', area: 'Lists', name: 'Past lists', reach: 'link' },
	{ route: '/lists/tasks', area: 'Lists', name: 'Tasks', reach: 'link' },
	{ route: '/lists/tasks/new', area: 'Lists', name: 'New task', reach: 'link' },
	{ route: '/lists/tasks/[id]', area: 'Lists', name: 'A task', reach: 'link' },
	{ route: '/lists/tasks/[id]/edit', area: 'Lists', name: 'Edit a task', reach: 'link' },
	{ route: '/lists/tasks/past', area: 'Lists', name: 'Done tasks', reach: 'link' },
	{ route: '/workout/new', area: 'Lists', name: 'Build a workout (Hevy)', reach: 'link' },
	{ route: '/workout/[id]', area: 'Lists', name: 'A built workout', reach: 'link' },
	{
		route: '/workout/[id]/edit',
		area: 'Lists',
		name: 'Edit a built workout',
		reach: 'after',
		note: 'Only for a workout you can still change'
	},

	// Money
	{ route: '/money', area: 'Money', name: 'Money', reach: 'link' },
	{ route: '/money/new', area: 'Money', name: 'New money group', reach: 'link' },
	{ route: '/money/[groupId]', area: 'Money', name: 'A group’s expenses', reach: 'link' },
	{ route: '/money/[groupId]/expenses/new', area: 'Money', name: 'Add an expense', reach: 'link' },
	{
		route: '/money/[groupId]/expenses/[expenseId]',
		area: 'Money',
		name: 'An expense',
		reach: 'link'
	},
	{
		route: '/money/[groupId]/recurring/[billId]',
		area: 'Money',
		name: 'A recurring bill',
		reach: 'link'
	},
	{ route: '/money/[groupId]/reports', area: 'Money', name: 'Reports', reach: 'link' },
	{ route: '/money/[groupId]/settings', area: 'Money', name: 'Group settings', reach: 'link' },
	{ route: '/money/[groupId]/settle', area: 'Money', name: 'Settle up', reach: 'link' },
	{
		route: '/money/[groupId]/settlements/[settlementId]',
		area: 'Money',
		name: 'A settlement',
		reach: 'link'
	},
	{
		route: '/money/personal',
		area: 'Money',
		name: 'Start My spending',
		reach: 'after',
		note: 'Shown until you’ve set up My spending; then the card opens it'
	},
	{ route: '/money/work', area: 'Money', name: 'Work expenses', reach: 'link' },

	// Home
	{ route: '/home', area: 'Home', name: 'Home', reach: 'link' },
	{ route: '/notifications', area: 'Home', name: 'What’s new (all notifications)', reach: 'link' },
	{ route: '/home/notes/new', area: 'Home', name: 'New note', reach: 'link' },
	{ route: '/home/notes/[id]', area: 'Home', name: 'Edit a note', reach: 'link' },
	{ route: '/home/notes/[id]/view', area: 'Home', name: 'A note', reach: 'link' },
	{ route: '/home/settings', area: 'Home', name: 'Home settings', reach: 'link' },
	{ route: '/home/sitter', area: 'Home', name: 'House-sitter link', reach: 'link' },

	// Training
	{ route: '/training', area: 'Training', name: 'Training', reach: 'link' },
	{ route: '/training/setup', area: 'Training', name: 'Training setup', reach: 'link' },
	{
		route: '/training/plan',
		area: 'Training',
		name: 'Your plan',
		reach: 'after',
		note: 'Once Hevy is connected and a plan is built'
	},
	{
		route: '/training/plan/[key]',
		area: 'Training',
		name: 'Change a session',
		reach: 'after',
		note: 'Open a session on the plan, then Change this session'
	},
	{
		route: '/training/session/[key]',
		area: 'Training',
		name: 'A session',
		reach: 'after',
		note: 'Once a plan is running'
	},
	{ route: '/training/body', area: 'Training', name: 'Body', reach: 'link' },
	{
		route: '/training/lifts/[id]',
		area: 'Training',
		name: 'A lift’s progress',
		reach: 'after',
		note: 'Once a plan is running'
	},
	{ route: '/training/workouts/[id]', area: 'Training', name: 'A logged workout', reach: 'link' },

	// You
	{ route: '/profile', area: 'You', name: 'You and friends', reach: 'link' },
	{ route: '/goal', area: 'You', name: 'Your goal for the year', reach: 'link' },
	{ route: '/goal/new', area: 'You', name: 'Setting a goal', reach: 'link' },
	{
		route: '/goal/edit',
		area: 'You',
		name: 'Changing a goal',
		reach: 'after',
		note: 'Edit on the goal, once one is set; before that it goes to Your goal'
	},
	{
		route: '/goal/gear',
		area: 'You',
		name: 'What a goal needs, with rough prices',
		reach: 'after',
		note: 'What you’ll need on the goal, once one is set; before that it goes to Your goal'
	},
	{
		route: '/goal/measure',
		area: 'You',
		name: 'Keeping track of a goal, by a number or a feeling',
		reach: 'after',
		note: 'Measure it on the goal, once one is set; before that it goes to Your goal'
	},
	{
		route: '/goal/update',
		area: 'You',
		name: 'Goal update, once a month',
		reach: 'after',
		note: 'Today’s first tile, once there’s a month to look back on; before that it goes to Your goal'
	},
	{
		route: '/goal/pot/[id]',
		area: 'Money',
		name: 'A savings pot kept from a goal',
		reach: 'after',
		note: 'Its card in Money, once a goal with money in its pot is let go; before that it goes to Money'
	},
	{ route: '/profile/edit', area: 'You', name: 'Edit profile', reach: 'link' },
	{ route: '/profile/details', area: 'You', name: 'Details and account', reach: 'link' },
	{ route: '/account/password', area: 'You', name: 'Change password', reach: 'link' },
	{ route: '/account/delete', area: 'You', name: 'Delete my account', reach: 'link' },
	{ route: '/profile/manage', area: 'You', name: 'Manage friends', reach: 'link' },
	{ route: '/profile/[id]', area: 'You', name: 'A friend', reach: 'link' },
	{ route: '/people/[id]', area: 'You', name: 'Someone’s public profile', reach: 'link' },
	{ route: '/postcards/new', area: 'You', name: 'Send a postcard', reach: 'link' },
	{ route: '/postcards/[id]', area: 'You', name: 'A postcard', reach: 'link' },
	{ route: '/profile/preferences', area: 'You', name: 'Preferences', reach: 'link' },
	{
		route: '/profile/preferences/calendars',
		area: 'You',
		name: 'Apple Calendar',
		reach: 'link'
	},
	{ route: '/profile/preferences/health', area: 'You', name: 'Apple Health', reach: 'link' },
	{ route: '/profile/preferences/hevy', area: 'You', name: 'Hevy', reach: 'link' },
	{
		route: '/profile/preferences/connection',
		area: 'You',
		name: 'Connection log',
		reach: 'link'
	},
	{
		route: '/home/profile',
		area: 'You',
		name: 'Old address: edit your profile',
		reach: 'redirect',
		to: '/profile/details'
	},
	{
		route: '/profile/public',
		area: 'You',
		name: 'Old address: public profile',
		reach: 'redirect',
		to: '/profile/edit'
	},

	// Help
	{ route: '/privacy', area: 'Help', name: 'Privacy', reach: 'link' },
	{ route: '/release-notes', area: 'Help', name: 'Release notes', reach: 'link' },

	// Signed out and setup
	{ route: '/welcome', area: 'Signed out and setup', name: 'Welcome', reach: 'direct' },
	{ route: '/login', area: 'Signed out and setup', name: 'Sign in', reach: 'direct' },
	{ route: '/signup', area: 'Signed out and setup', name: 'Sign up', reach: 'direct' },
	{ route: '/forgot', area: 'Signed out and setup', name: 'Forgot password', reach: 'direct' },
	{ route: '/setup', area: 'Signed out and setup', name: 'Setup: start', reach: 'direct' },
	{
		route: '/setup/profile',
		area: 'Signed out and setup',
		name: 'Setup: your profile',
		reach: 'direct'
	},
	{
		route: '/setup/build',
		area: 'Signed out and setup',
		name: 'Setup: make a home',
		reach: 'direct'
	},
	{
		route: '/setup/join',
		area: 'Signed out and setup',
		name: 'Setup: join a home',
		reach: 'direct'
	},

	// Shared links
	{ route: '/join/[token]', area: 'Shared links', name: 'Invite to a home', reach: 'direct' },
	{ route: '/friend/[token]', area: 'Shared links', name: 'Friend link', reach: 'direct' },
	{
		route: '/sitter/[token]',
		area: 'Shared links',
		name: 'What a house-sitter sees',
		reach: 'direct'
	}
];

export interface MapSetting {
	page: string;
	section: string;
	/** Text that must show on the page: the setting's or action's name. */
	label: string;
	kind: 'setting' | 'action' | 'link';
	/** A button to tap first, whose sheet holds it (its accessible name starts with this). */
	opens?: string;
}

const at =
	(page: string, section: string, kind: MapSetting['kind'] = 'setting', opens?: string) =>
	(...labels: string[]): MapSetting[] =>
		labels.map((label) => ({ page, section, label, kind, ...(opens ? { opens } : {}) }));

export const SETTINGS: MapSetting[] = [
	...at('/profile/preferences', 'Notifications', 'action')('Turn on notifications'),
	...at('/profile/preferences', 'Connected apps', 'link')('Apple Calendar', 'Apple Health', 'Hevy'),
	...at('/profile/preferences', 'Appearance')(
		'Automatic',
		'Light',
		'Dark',
		'Background through the day'
	),
	...at('/profile/preferences', 'Calmer screens')('Reduce glow effects', 'Steady placeholders'),
	...at('/profile/preferences', 'Today')('Daily summary', 'Cards shown', 'Layout'),
	...at('/profile/preferences', 'Just for fun')('Snow globe', 'Skinny dip'),
	...at('/profile/preferences', 'Money')('Settle-up nudge'),
	...at('/profile/preferences', 'Connection log', 'link')('Connection log'),
	...at(
		'/profile/preferences/health',
		'Apple Health',
		'action'
	)('Make my key', 'Delete my health readings'),
	...at('/profile/preferences/hevy', 'Hevy', 'action')('Connect'),
	...at('/home/settings', 'Everyone here')('Everyone here'),
	...at('/home/settings', 'Where home is')('Time zone', 'Money', 'Weather'),
	...at('/home/settings', 'Inviting people', 'action')('Create invite link'),
	...at('/home/settings', 'Home name', 'action')('Rename home'),
	...at('/home/settings', 'Leaving', 'action')('Leave home base'),
	...at('/money/[groupId]/settings', 'Group', 'action')('Rename group'),
	...at('/money/[groupId]/settings', 'Group')('In this group'),
	...at('/profile/details', 'Details')('First name', 'Last name', 'Pronouns', 'Date of birth'),
	...at('/profile/details', 'Account', 'link')('Change password', 'Delete my account'),
	...at('/profile/edit', 'Edit profile')('Add a photo', 'Nickname', 'Public profile', 'About you'),
	...at('/profile', 'Friends', 'action')('Send request', 'Make a friend link'),
	...at('/profile', 'You', 'link')('Preferences', 'Details and account', 'Manage friends'),
	...at('/home/sitter', 'House-sitter link', 'action')('Make a sitter link'),
	// Moved in the redesign: from the foot of Home into the You sheet (Home › your face).
	...at('/home', 'You sheet: help and privacy', 'link', 'You')(
		'Send feedback or ask for help',
		'Privacy',
		'Release notes',
		'Download my data',
		'Delete my account'
	),
	...at('/home', 'You sheet', 'link', 'You')(
		'You & friends',
		'Preferences',
		'Details and account',
		'House-sitter link',
		'Home settings'
	),
	...at('/home', 'Header', 'link')('Notifications')
];
