/**
 * Where you were on the Plans screen (list or calendar, its month and the day you picked), so
 * the way back from a plan returns there rather than to today. Kept for this visit to the app.
 */
let last = '/plans';

export const plansPlace = {
	get: () => last,
	set(url: URL) {
		if (url.pathname === '/plans') last = `${url.pathname}${url.search}`;
	}
};
