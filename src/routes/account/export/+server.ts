import { error } from '@sveltejs/kit';
import { getAccountDetails } from '#lib/features/account/account.server.js';
import { exportNote, withoutKeptOut } from '#lib/features/account/export.js';
import { listBlocked, listFriends } from '#lib/features/friends/friends.server.js';
import { getMyPublicProfile } from '#lib/features/friends/public-profile.server.js';
import { getFriendCode, listRequests } from '#lib/features/friends/requests.server.js';
import { getHousehold } from '#lib/features/household/household.server.js';
import { myLetterboxPlays } from '#lib/features/letterbox/letterbox.server.js';
import { listNotes } from '#lib/features/notes/notes.server.js';
import { dbError } from '#lib/server/db.js';
import { todayISO } from '#lib/time.js';
import type { RequestHandler } from './$types';

/**
 * Everything you can see in home base, as one JSON file: your profile, your friends and anyone
 * you've blocked, and your home's tasks, lists, plans, money (and your work marks), recipes, feed,
 * postcards, house-sitter links and notes (photos listed), plus your notifications and the phones
 * they go to. Row-level security decides what each table gives back; then anything that works as a
 * key stays out (secret notes' bodies, push keys, sitter token hashes, iCloud addresses: see
 * features/account/export.ts). Photos are listed by their storage path; the pictures stay put.
 *
 * Every table comes back in one call with every row (download_my_data): asked for one by one, the
 * API stops each at 1,000. Anything that couldn't be read is named under `couldNotRead`, so the
 * file never looks complete when it isn't.
 */

const TABLES = [
	'tasks',
	'lists',
	'list_items',
	'pantry_staples',
	'plans',
	'plan_surprises',
	'plan_bring_items',
	'place_lookups',
	'mahjong_sessions',
	'mahjong_awards',
	'bin_chicken_goes',
	'bin_chicken_picks',
	'dinner_checkins',
	'recipes',
	'recipe_ratings',
	'recipe_interests',
	'recipe_photos',
	'expense_groups',
	'expense_group_members',
	'expenses',
	'expense_shares',
	'expense_work_marks',
	'recurring_expenses',
	'settlements',
	'feed_posts',
	'feed_replies',
	'feed_reactions',
	'postcards',
	'postcard_reactions',
	'postcard_replies',
	'plan_invites',
	'plan_responses',
	'sitter_links',
	'home_note_photos',
	'notifications',
	'push_subscriptions',
	// Your own: training answers and blocks, the copy of your Hevy workouts, Apple Health readings.
	'training_profiles',
	'training_blocks',
	'hevy_workouts',
	'health_samples',
	// Your own: goals, the days you ticked, your look backs, your savings pot and what
	// you keep track of.
	'goals',
	'goal_days',
	'goal_check_ins',
	'goal_savings',
	'goal_marks'
] as const;

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user && !locals.sampleMode) error(401, 'Sign in to download your data.');

	const [account, publicProfile, notes, friends, blocked, requests, friendCode] = await Promise.all(
		[
			getAccountDetails(locals),
			getMyPublicProfile(locals),
			locals.householdId || locals.sampleMode ? listNotes(locals) : [],
			listFriends(locals),
			listBlocked(locals),
			listRequests(locals),
			// No code yet for someone who hasn't finished their profile.
			getFriendCode(locals).catch(() => null)
		]
	);

	const home =
		locals.householdId || locals.sampleMode
			? await getHousehold(locals).then(({ household }) => ({
					name: household.name,
					timeZone: locals.home.timeZone,
					currency: locals.home.currency,
					people: household.members.map((person) => ({
						name: person.displayName,
						owner: household.ownerIds.includes(person.id)
					}))
				}))
			: null;

	const tables: Record<string, unknown[]> = {};
	let couldNotRead: string[] = [];
	if (locals.supabase) {
		const [{ data, error: readError }, letterbox] = await Promise.all([
			locals.supabase.rpc('download_my_data', { table_names: [...TABLES] }),
			// Phones can't read this one (it would give the day's word away), so the server does.
			myLetterboxPlays(locals)
		]);
		if (readError) dbError(readError);
		const answer = data as { tables: Record<string, unknown[]>; unread: string[] };
		for (const table of TABLES)
			if (answer.tables[table]) tables[table] = withoutKeptOut(table, answer.tables[table]);
		couldNotRead = answer.unread;
		if (letterbox) tables.letterbox_plays = letterbox;
		else couldNotRead.push('letterbox_plays');
		if (couldNotRead.length) console.error('[export] could not read', couldNotRead.join(', '));
	}

	const body = {
		exportedAt: new Date().toISOString(),
		...(couldNotRead.length ? { couldNotRead } : {}),
		account,
		publicProfile,
		home,
		friends: friends.map(({ name, homeName, friendsSince }) => ({ name, homeName, friendsSince })),
		blocked: blocked.map(({ name }) => name),
		friendCode,
		friendRequests: requests.map(({ name, incoming, createdAt }) => ({
			name,
			direction: incoming ? 'received' : 'sent',
			createdAt
		})),
		notes: notes.map(exportNote),
		...tables
	};

	return new Response(JSON.stringify(body, null, '\t'), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'content-disposition': `attachment; filename="home-base-${todayISO()}.json"`,
			'cache-control': 'no-store'
		}
	});
};
