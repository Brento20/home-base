/** Pages for someone signed out: a data request sent to sign in from one of these stays put. */
export const SIGNED_OUT_PAGES = ['/welcome', '/login', '/signup', '/forgot'];

/**
 * Whether a data request redirected to `target` (the session has gone) should take you there from
 * `here`: not when you're on it already, or on another signed-out page (that was a reload loop).
 */
export function followSignOut(target: string, here: string) {
	const to = new URL(target, here).pathname;
	const at = new URL(here).pathname;
	return to !== at && !SIGNED_OUT_PAGES.includes(at);
}
