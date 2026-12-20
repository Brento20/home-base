import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** The game was called Mahjong at first; it's Baoyu now. Old links still land in the right place. */
export const load: PageServerLoad = () => redirect(308, '/games/baoyu');
