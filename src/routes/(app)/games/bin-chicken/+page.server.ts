import { picnicDay } from '#lib/features/binchicken/binchicken.server.js';
import { listFriends } from '#lib/features/friends/friends.server.js';
import type { PageServerLoad } from './$types';

/**
 * Bin Chicken: where today's picnic is, your goes, how everyone at home is going, your stamps, and
 * friends a challenge postcard can reach (they're in a home). Opening the page writes nothing; a
 * go starts when you press Play (play/+server.ts).
 */
export const _read = (async ({ locals }) => {
	const [day, friends] = await Promise.all([picnicDay(locals), listFriends(locals)]);
	return {
		day,
		friends: friends
			.filter((friend) => friend.homeName)
			.map(({ id, name, initials, colour }) => ({ id, name, initials, colour }))
	};
}) satisfies PageServerLoad;
