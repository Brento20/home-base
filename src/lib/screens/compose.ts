import type { DataValue } from '#lib/data/readers.server.js';
import { monthKey, type DataKey } from '#lib/data/domains.js';
import type { DisplayPrefs } from '#lib/display.js';
import { settleNudge } from '#lib/features/expenses/nudge.js';
import { FEED_PAGE } from '#lib/features/feed/pages.js';
import { inviteYear, mainGoal } from '#lib/features/goals/goal.js';
import { monthFromParam } from '#lib/features/plans/calendar.js';
import { PLANS_PAGE, pickComingUp, plansYoureIn } from '#lib/features/plans/coming.js';
import { mergeComingUp } from '#lib/features/today/coming-up.js';
import { summariseWeek } from '#lib/features/today/week-summary.js';
import { todayISO } from '#lib/time.js';
import type { Profile } from '#lib/types.js';

/**
 * Each tab built from the app's shared data (src/lib/data/domains.ts), the same on the server
 * (rendering a page) and the phone. A tab says which pieces it needs, what it can draw before
 * they arrive (`guess`), and how they make the screen (`compose`). Pieces two tabs share are
 * fetched once: Today and Home both read "tasks:week" and "scores", Today and Money both read
 * "money:groups", Today and Plans both read "plans:upcoming".
 */

/** What every tab knows without asking: who you are and your home (the layout's data). */
export interface ScreenContext {
	me: Profile;
	household: { members: Profile[] };
	display: DisplayPrefs;
}

type Pieces = { [K in DataKey]?: unknown };
const piece = <K extends DataKey>(pieces: Pieces, key: K) => pieces[key] as DataValue<K>;

/** List or month: how Plans opens. Asked for in the address, else as you last left it. */
export type PlansView = 'list' | 'calendar';

export const PLANS_VIEW_COOKIE = 'plans-view';

export function plansView(url: URL, remembered: string | null | undefined): PlansView {
	const asked = url.searchParams.get('view');
	if (asked === 'list' || asked === 'calendar') return asked;
	if (url.searchParams.has('month')) return 'calendar';
	return remembered === 'calendar' ? 'calendar' : 'list';
}

const nowISO = () => new Date().toISOString();

/** For goals' row on Tasks and Plans. Null without one; undefined if it couldn't be read. */
const goalRow = (pieces: Pieces) => {
	const mine = piece(pieces, 'goals:mine');
	return mine ? mainGoal(mine.goals, todayISO()) : undefined;
};

export const SCREENS = {
	today: {
		keys: (): DataKey[] => [
			'plans:upcoming',
			'tasks:week',
			'lists:active',
			'scores',
			'money:groups',
			'start',
			'letterbox',
			'baoyu',
			'binchicken',
			'goals:mine'
		],
		streams: ['screen'] as const,
		guess: () => ({ today: todayISO() }),
		compose: (pieces: Pieces, context: ScreenContext) => {
			const plans = plansYoureIn(piece(pieces, 'plans:upcoming').slice(0, 20));
			const tasks = piece(pieces, 'tasks:week');
			const groups = piece(pieces, 'money:groups');
			const mine = piece(pieces, 'goals:mine');
			const week = summariseWeek(context.me.id, plans, tasks, groups, context.household.members);
			return {
				screen: {
					start: piece(pieces, 'start'),
					week: { plain: week.plain, fingerprint: week.key },
					comingUp: mergeComingUp(pickComingUp(plans, 6), tasks),
					letterbox: piece(pieces, 'letterbox'),
					baoyu: piece(pieces, 'baoyu'),
					binchicken: piece(pieces, 'binchicken'),
					// Your goal's card, or the offer to set one (only around New Year).
					// Once they've got there, or said not today, it has nothing to ask.
					goal:
						mine &&
						mainGoal(
							mine.goals.filter((goal) => !goal.reachedOn && !goal.skipped?.includes(todayISO())),
							todayISO()
						),
					goalInvite: mine && inviteYear(mine.goals, mine.declined, todayISO()),
					lists: piece(pieces, 'lists:active').slice(0, 4),
					scores: piece(pieces, 'scores'),
					// Settle-up nudge: only for someone who's chosen an amount (display preferences).
					nudge: settleNudge(groups, context.me.id, context.display.settleNudge)
				},
				today: todayISO()
			};
		}
	},
	feed: {
		keys: (): DataKey[] => ['feed'],
		streams: ['feed'] as const,
		guess: () => ({}),
		compose: (pieces: Pieces) => ({ feed: { ...piece(pieces, 'feed'), pageSize: FEED_PAGE } })
	},
	plans: {
		keys: (_url: URL, view: PlansView, month: string): DataKey[] => [
			view === 'list' ? 'plans:upcoming' : monthKey(month),
			'goals:mine'
		],
		streams: ['list', 'entries'] as const,
		// A month's grid needs no data, and the list can wait in placeholders.
		guess: (_url: URL, view: PlansView, month: string) =>
			view === 'list'
				? { view, today: todayISO(), now: nowISO() }
				: { view, month, today: todayISO(), now: nowISO() },
		compose: (pieces: Pieces, _context: ScreenContext, view: PlansView, month: string) => {
			if (view === 'list') {
				const upcoming = piece(pieces, 'plans:upcoming');
				return {
					view: 'list' as const,
					list: {
						plans: upcoming.slice(0, PLANS_PAGE),
						hasMore: upcoming.length > PLANS_PAGE,
						goal: goalRow(pieces)
					},
					today: todayISO(),
					now: nowISO()
				};
			}
			return {
				view: 'calendar' as const,
				month,
				entries: { ...piece(pieces, monthKey(month)), goal: goalRow(pieces) },
				today: todayISO(),
				now: nowISO()
			};
		}
	},
	lists: {
		keys: (): DataKey[] => ['lists:active', 'tasks:dinners'],
		streams: ['screen'] as const,
		guess: () => ({ today: todayISO() }),
		compose: (pieces: Pieces) => ({
			screen: { lists: piece(pieces, 'lists:active'), dinners: piece(pieces, 'tasks:dinners') },
			today: todayISO()
		})
	},
	tasks: {
		keys: (): DataKey[] => ['tasks:open', 'goals:mine'],
		streams: ['screen'] as const,
		guess: () => ({ today: todayISO() }),
		compose: (pieces: Pieces) => ({
			screen: { tasks: piece(pieces, 'tasks:open'), goal: goalRow(pieces) },
			today: todayISO()
		})
	},
	money: {
		keys: (): DataKey[] => ['money:groups', 'money:personal', 'goals:mine'],
		streams: ['screen'] as const,
		guess: () => ({}),
		compose: (pieces: Pieces) => ({
			screen: {
				groups: piece(pieces, 'money:groups').filter((group) => !group.personal),
				personal: piece(pieces, 'money:personal'),
				// For a goal's savings pot or money kept, which only its owner sees.
				goal: mainGoal(piece(pieces, 'goals:mine')?.goals ?? [], todayISO()),
				// And pots kept from goals let go. A copy an older version left on the phone has none.
				pots: piece(pieces, 'goals:mine')?.pots ?? []
			}
		})
	},
	home: {
		keys: (): DataKey[] => [
			'notes',
			'tasks:week',
			'scores',
			'notifications',
			'baoyu',
			'binchicken',
			'goals:home'
		],
		streams: ['screen'] as const,
		guess: () => ({}),
		compose: (pieces: Pieces) => ({
			screen: {
				notes: piece(pieces, 'notes'),
				notifications: piece(pieces, 'notifications'),
				chores: piece(pieces, 'tasks:week').filter((task) => !task.recipeId),
				scores: piece(pieces, 'scores'),
				baoyu: piece(pieces, 'baoyu'),
				binchicken: piece(pieces, 'binchicken'),
				goals: piece(pieces, 'goals:home')
			}
		})
	}
} satisfies Record<
	string,
	{
		keys: (url: URL, view: PlansView, month: string) => DataKey[];
		streams: readonly string[];
		guess: (url: URL, view: PlansView, month: string) => Record<string, unknown>;
		compose: (pieces: Pieces, context: ScreenContext, view: PlansView, month: string) => object;
	}
>;

export type ScreenName = keyof typeof SCREENS;
export type ScreenData<N extends ScreenName> = ReturnType<(typeof SCREENS)[N]['compose']>;

/** Every piece the tabs open with, for fetching them all ahead in one request. */
export const TAB_KEYS: DataKey[] = [
	...new Set(
		(['today', 'feed', 'lists', 'tasks', 'money', 'home'] as const).flatMap((name) =>
			SCREENS[name].keys()
		)
	),
	'plans:upcoming'
];

export const monthFor = (url: URL) => monthFromParam(url.searchParams.get('month'), todayISO());
