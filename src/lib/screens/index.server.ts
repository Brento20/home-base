import type { RequestEvent } from '@sveltejs/kit';
import { homeScreen, listsScreen, moneyScreen, plansScreen, tasksScreen } from './tabs.server.js';
import { feedScreen, todayScreen } from './today.server.js';

/** Every screen /screen/<name> can send, by name. */
export const SCREENS = {
	today: todayScreen,
	feed: feedScreen,
	plans: plansScreen,
	lists: listsScreen,
	tasks: tasksScreen,
	money: moneyScreen,
	home: homeScreen
} satisfies Record<string, (event: RequestEvent) => Promise<Record<string, unknown>>>;

export type ScreenName = keyof typeof SCREENS;
/** What a screen sends, all of it arrived. */
export type ScreenData<N extends ScreenName> = Awaited<ReturnType<(typeof SCREENS)[N]>>;
