/**
 * Deleting your account: what the page says will happen, worked out from who else is home.
 * Kept apart from delete-account.server.ts so the words can be tested on their own.
 */

export interface DeletionFacts {
	/** The home they live in, or null before they've made or joined one. */
	homeName: string | null;
	/** Nobody else lives there, so the home goes too. */
	alone: boolean;
	/** They're its only owner, and someone else will take over. */
	handsOver: boolean;
	/** They still owe, or are owed, money in a shared group. */
	unsettled: boolean;
}

export interface DeletionWords {
	goes: string[];
	stays: string[];
	/** Worth sorting out first, or null. */
	warning: string | null;
}

export function deletionWords({
	homeName,
	alone,
	handsOver,
	unsettled
}: DeletionFacts): DeletionWords {
	const goes = [
		'Your profile, photo, sign-in, friends and friend links',
		'Your posts, replies, reactions and postcards, photos included',
		'Your own spending, goals, connected calendars, health, training and game scores'
	];
	if (!homeName) return { goes, stays: [], warning: null };
	if (alone)
		return {
			goes: [...goes, `${homeName} and everything in it, since you’re the only one there`],
			stays: [],
			warning: null
		};
	const stays = [
		`Plans, lists, jobs, notes and recipes you added to ${homeName}, without your name`,
		'Shared expenses and repayments, under “Former housemate”, so nobody’s balance changes'
	];
	if (handsOver) stays.push(`${homeName} itself. Whoever’s been there longest becomes the owner`);
	return {
		goes,
		stays,
		warning: unsettled
			? 'You’re not square with your housemates yet. Settle up first if you can: the balance stays after you’ve gone.'
			: null
	};
}
