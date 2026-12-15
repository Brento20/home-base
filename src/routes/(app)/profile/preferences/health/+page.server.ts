import {
	createHealthKey,
	disconnectHealth,
	myHealth,
	myHealthLink
} from '#lib/features/training/health.server.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * Preferences › Apple Health: the key for the iPhone Shortcut that sends heart rate and energy
 * from Apple Health, when it last sent anything, and how to set the Shortcut up.
 */
export const load: PageServerLoad = async ({ locals, url }) => {
	const link = await myHealthLink(locals);
	const week = link
		? await myHealth(locals, new Date(Date.now() - 7 * 86_400_000).toISOString())
		: [];
	return {
		link,
		address: `${url.origin}/health`,
		counts: {
			heart: week.filter((sample) => sample.kind === 'heart_rate').length,
			energy: week.filter((sample) => sample.kind === 'active_energy').length,
			resting: week.filter((sample) => sample.kind === 'resting_heart_rate').length
		}
	};
};

export const actions: Actions = {
	key: async ({ locals }) => ({ key: await createHealthKey(locals) }),
	disconnect: async ({ locals }) => {
		await disconnectHealth(locals);
		return { disconnected: true };
	},
	forget: async ({ locals }) => {
		await disconnectHealth(locals, { forget: true });
		return { forgotten: true };
	}
};
