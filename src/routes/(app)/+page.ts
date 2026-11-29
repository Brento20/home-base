import { screen } from '#lib/ui/screen.js';
import type { PageLoad } from './$types';

// From the phone's copy when it has one (src/lib/ui/screen.ts). The feed is its own screen, so
// it never holds up the rest: it's below the fold.
export const load: PageLoad = async (event) => {
	const [today, feed] = await Promise.all([screen(event, 'today'), screen(event, 'feed')]);
	return { ...today, ...feed };
};
