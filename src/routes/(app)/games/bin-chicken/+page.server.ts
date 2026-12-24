import { picnicDay } from '#lib/features/binchicken/binchicken.server.js';
import type { PageServerLoad } from './$types';

/**
 * Bin Chicken: where today's picnic is, your goes, how everyone at home is going and your stamps.
 * Opening the page writes nothing; a go starts when you press Play (play/+server.ts).
 */
export const _read = (async ({ locals }) => ({
	day: await picnicDay(locals)
})) satisfies PageServerLoad;
