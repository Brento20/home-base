/**
 * Where "back" goes from a goal: the tab they came from (Today's card, the pot in Money), kept
 * while they're in and out of its other pages, so leaving never drops them somewhere new. Home,
 * where goals live, when there's nothing to go on. Only ever set in the browser.
 */
import type { Back } from '#lib/ui/back.js';

const HOME: Back = { href: '/home', name: 'Home' };
const TABS: Record<string, Back> = {
	'/': { href: '/', name: 'Today' },
	'/home': HOME,
	'/money': { href: '/money', name: 'Money' },
	'/plans': { href: '/plans', name: 'Plans' },
	'/lists/tasks': { href: '/lists/tasks', name: 'Tasks' }
};
let came = $state.raw<Back>(HOME);

/** Call with the page they arrived from. Any that isn't a way in changes nothing. */
export function arrivedFrom(path: string | undefined) {
	came = (path && TABS[path]) || came;
}
export const wayBack = () => came;
