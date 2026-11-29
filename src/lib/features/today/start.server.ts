import type { Cookies } from '@sveltejs/kit';
import { START_COOKIE } from './getting-started.js';

/** The getting-started card is done (or dismissed): it stays gone on this phone. */
export function rememberStarted(cookies: Cookies) {
	cookies.set(START_COOKIE, '1', {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: 31_536_000
	});
}
