import { error } from '@sveltejs/kit';
import { isReaction } from '#lib/features/feed/reactions.js';
import { getHouseholdId, myId } from '#lib/features/household/household.server.js';
import { dbError, friendlyMessage, isUuid } from '#lib/server/db.js';
import {
	sampleAccount,
	sampleFriends,
	samplePostcards,
	sampleSentPostcards
} from '#lib/server/sample-data.js';
import { photoExtension, photoProblem, toBase64 } from '#lib/features/feed/photo-rules.js';
import { answersTo, picnicOn } from '#lib/features/binchicken/answers.server.js';
import { myPlaysOn } from '#lib/features/letterbox/letterbox.server.js';
import { treasureCards } from '#lib/features/mahjong/cabinet.server.js';
import { myGamesOn } from '#lib/features/mahjong/mahjong.server.js';
import { isTileId } from '#lib/features/mahjong/tiles.js';
import type {
	FeedPost,
	FeedReaction,
	FieldErrors,
	PostcardBaoyu,
	PostcardGame
} from '#lib/types.js';
import { POSTCARD_MAX } from './friends.js';
import { downloadPhoto, pairSmall, uploadSmall, withSmall } from '#lib/server/photo-files.js';

/**
 * Postcards: a photo, a few lines or both, from friends, landing in your home's feed (see
 * friends.ts). Photos live in the private postcard-photos bucket under the sender's id.
 * send_postcard checks the sender and receiver are friends, in different homes, and not blocked;
 * row-level security shows a postcard only to the home it was sent to and to its sender, and
 * lets either remove it. Both can react and reply too; each reaction and reply carries its
 * giver's name, filled in by the database (20261125000200_postcard_conversations.sql).
 */

interface PostcardRow {
	id: string;
	photo_path: string | null;
	from_profile: string | null;
	to_profile: string | null;
	from_name: string;
	from_initials: string;
	from_colour: string;
	from_home: string;
	body: string;
	created_at: string;
	letterbox: unknown;
	baoyu: unknown;
	binchicken: unknown;
	postcard_reactions: { profile_id: string; reaction: FeedReaction; name: string }[];
	postcard_replies: {
		id: string;
		author_id: string | null;
		author_name: string;
		author_initials: string;
		author_colour: string;
		body: string;
		created_at: string;
	}[];
}

const COLUMNS = `id, from_profile, to_profile, from_name, from_initials, from_colour, from_home, body,
	photo_path, created_at, letterbox, baoyu, binchicken,
	postcard_reactions ( profile_id, reaction, name ),
	postcard_replies ( id, author_id, author_name, author_initials, author_colour, body, created_at )`;
const BUCKET = 'postcard-photos';

/** A postcard shaped like a feed post, so the feed can show both in one list. */
const toFeedPost = (row: PostcardRow): FeedPost => ({
	id: row.id,
	authorId: null,
	body: row.body,
	// Served from this app (routes/(app)/postcards/[id]/photo), read with the viewer's session.
	photoUrl: row.photo_path ? `/postcards/${row.id}/photo` : null,
	createdAt: new Date(row.created_at).toISOString(),
	reactions: row.postcard_reactions.map((entry) => ({
		profileId: entry.profile_id,
		reaction: entry.reaction,
		name: entry.name
	})),
	replies: [...row.postcard_replies]
		.sort((a, b) => a.created_at.localeCompare(b.created_at))
		.map((reply) => ({
			id: reply.id,
			authorId: reply.author_id,
			body: reply.body,
			createdAt: new Date(reply.created_at).toISOString(),
			author: {
				name: reply.author_name,
				initials: reply.author_initials,
				colour: reply.author_colour
			}
		})),
	plans: [],
	postcard: {
		profileId: row.from_profile,
		toProfileId: row.to_profile,
		name: row.from_name,
		initials: row.from_initials,
		colour: row.from_colour,
		home: row.from_home,
		letterbox: gameOf(row.letterbox),
		baoyu: baoyuOf(row.baoyu),
		binchicken: picnicOn(row.binchicken)
	}
});

/** A challenge postcard's result, checked over (the server wrote it, but it's still JSON). */
function gameOf(value: unknown): PostcardGame | null {
	if (!value || typeof value !== 'object') return null;
	const game = value as Record<string, unknown>;
	const marks = Array.isArray(game.marks)
		? game.marks.filter((row): row is string => typeof row === 'string' && /^[cpa]{5}$/.test(row))
		: [];
	if (typeof game.number !== 'number' || typeof game.day !== 'string' || !marks.length) return null;
	return {
		number: game.number,
		day: game.day,
		marks: marks.slice(0, 6),
		solved: game.solved === true,
		hint: game.hint === true,
		mine: null
	};
}

/** A Baoyu challenge's day, checked over; the tile's names are filled in by withMine. */
function baoyuOf(value: unknown): PostcardBaoyu | null {
	if (!value || typeof value !== 'object') return null;
	const game = value as Record<string, unknown>;
	if (
		typeof game.gameDate !== 'string' ||
		typeof game.tileId !== 'string' ||
		!isTileId(game.tileId) ||
		!Number.isInteger(game.flips)
	)
		return null;
	return {
		gameDate: game.gameDate,
		tileId: game.tileId,
		english: '',
		chinese: '',
		kind: game.kind === 'familiar' ? 'familiar' : 'new',
		flips: game.flips as number,
		mine: null
	};
}

/** Your own result for each challenge postcard's day, for the head to head. */
async function withMine(locals: App.Locals, posts: FeedPost[]): Promise<FeedPost[]> {
	await Promise.all([withBaoyu(locals, posts), withPicnics(locals, posts)]);
	const days = posts.flatMap((post) =>
		post.postcard?.letterbox ? [post.postcard.letterbox.day] : []
	);
	if (!days.length) return posts;
	const mine = await myPlaysOn(locals, days);
	for (const post of posts) {
		const game = post.postcard?.letterbox;
		const play = game ? mine.get(game.day) : undefined;
		if (game && play?.finished)
			game.mine = { marks: play.marks, solved: play.solved, hint: play.hint };
	}
	return posts;
}

/** Bin Chicken challenges: how the answer's going (yours, or your friend's to one you sent). */
async function withPicnics(locals: App.Locals, posts: FeedPost[]) {
	const cards = posts.filter((post) => post.postcard?.binchicken);
	const answers = await answersTo(
		locals,
		cards.map((post) => post.id)
	);
	for (const post of cards) post.postcard!.binchicken!.answer = answers.get(post.id) ?? null;
}

/** Baoyu challenges: the tile's names, and your own flips that day once you've finished. */
async function withBaoyu(locals: App.Locals, posts: FeedPost[]) {
	const games = posts.flatMap((post) => (post.postcard?.baoyu ? [post.postcard.baoyu] : []));
	if (!games.length) return;
	const [cards, mine] = await Promise.all([
		treasureCards(games.map((game) => game.tileId)),
		myGamesOn(
			locals,
			games.map((game) => game.gameDate)
		)
	]);
	for (const game of games) {
		game.english = cards[game.tileId]?.english ?? '';
		game.chinese = cards[game.tileId]?.chinese ?? '';
		game.mine = mine.get(game.gameDate) ?? null;
	}
}

/** The newest `limit` postcards sent to your home (or the `limit` before `before`), plus one to tell if there are more. */
export async function listPostcards(
	locals: App.Locals,
	limit: number,
	before?: string
): Promise<FeedPost[]> {
	if (!locals.supabase)
		return withMine(
			locals,
			samplePostcards
				.filter((card) => !before || card.createdAt < before)
				.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
				.slice(0, limit + 1)
		);

	let query = locals.supabase
		.from('postcards')
		.select(COLUMNS)
		.eq('to_household', await getHouseholdId(locals));
	if (before) query = query.lt('created_at', before);
	const { data, error: readError } = await query
		.order('created_at', { ascending: false })
		.limit(limit + 1);
	if (readError) dbError(readError);
	return withMine(locals, ((data ?? []) as unknown as PostcardRow[]).map(toFeedPost));
}

const sampleCard = (id: string) =>
	[...samplePostcards, ...sampleSentPostcards].find((card) => card.id === id);

/** One postcard, for the home it went to or the person who sent it. */
export async function getPostcard(locals: App.Locals, id: string): Promise<FeedPost> {
	if (!locals.supabase) {
		const card = sampleCard(id);
		if (!card) error(404, 'That postcard has been taken down.');
		return (await withMine(locals, [card]))[0];
	}
	const { data, error: readError } = await locals.supabase
		.from('postcards')
		.select(COLUMNS)
		.eq('id', id)
		.maybeSingle();
	if (readError) dbError(readError);
	if (!data) error(404, 'That postcard has been taken down.');
	return (await withMine(locals, [toFeedPost(data as unknown as PostcardRow)]))[0];
}

/** Every postcard between you and a friend, both ways, newest first. */
export async function listPostcardsBetween(
	locals: App.Locals,
	friendId: string,
	limit = 30
): Promise<FeedPost[]> {
	const me = myId(locals);
	if (!locals.supabase)
		return [...samplePostcards, ...sampleSentPostcards]
			.filter(
				(card) =>
					(card.postcard?.profileId === me && card.postcard.toProfileId === friendId) ||
					card.postcard?.profileId === friendId
			)
			.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
			.slice(0, limit);

	// The friend's id comes from the address and goes into a filter string: only a real id may.
	if (!isUuid(friendId)) return [];
	const home = await getHouseholdId(locals);
	const { data, error: readError } = await locals.supabase
		.from('postcards')
		.select(COLUMNS)
		.or(
			`and(from_profile.eq.${me},to_profile.eq.${friendId}),and(from_profile.eq.${friendId},to_household.eq.${home})`
		)
		.order('created_at', { ascending: false })
		.limit(limit);
	if (readError) dbError(readError);
	return ((data ?? []) as unknown as PostcardRow[]).map(toFeedPost);
}

/** Your newest postcards, sent and received (by anyone in your home), for your profile. */
export async function listRecentPostcards(locals: App.Locals, limit = 6): Promise<FeedPost[]> {
	const me = myId(locals);
	if (!locals.supabase)
		return [...samplePostcards, ...sampleSentPostcards]
			.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
			.slice(0, limit);

	const home = await getHouseholdId(locals);
	const { data, error: readError } = await locals.supabase
		.from('postcards')
		.select(COLUMNS)
		.or(`from_profile.eq.${me},to_household.eq.${home}`)
		.order('created_at', { ascending: false })
		.limit(limit);
	if (readError) dbError(readError);
	return ((data ?? []) as unknown as PostcardRow[]).map(toFeedPost);
}

// Reacting and replying ---------------------------------------------------------------------

export const POSTCARD_REPLY_MAX = 1000;

/** Sets your reaction to a postcard (one each); 'none' takes it back. As setReaction in feed. */
export async function setPostcardReaction(locals: App.Locals, id: string, reaction: string) {
	if (reaction !== 'none' && !isReaction(reaction)) error(400, 'Unknown reaction.');
	const me = myId(locals);

	if (!locals.supabase) {
		const card = await getPostcard(locals, id);
		card.reactions = card.reactions.filter((entry) => entry.profileId !== me);
		if (reaction !== 'none')
			card.reactions.push({ profileId: me, reaction, name: sampleAccount.nickname });
		return;
	}

	const { error: writeError } =
		reaction === 'none'
			? await locals.supabase
					.from('postcard_reactions')
					.delete()
					.eq('postcard_id', id)
					.eq('profile_id', me)
			: await locals.supabase
					.from('postcard_reactions')
					.upsert(
						{ postcard_id: id, profile_id: me, reaction },
						{ onConflict: 'postcard_id,profile_id' }
					);
	if (writeError) dbError(writeError);
}

export function parsePostcardReply(form: FormData) {
	const body = String(form.get('body') ?? '').trim();
	let problem: string | null = null;
	if (!body) problem = 'Write a reply first.';
	else if (body.length > POSTCARD_REPLY_MAX)
		problem = `Keep it under ${POSTCARD_REPLY_MAX} characters.`;
	return { body, problem };
}

export async function addPostcardReply(locals: App.Locals, id: string, body: string) {
	const me = myId(locals);
	if (!locals.supabase) {
		const card = await getPostcard(locals, id);
		card.replies.push({
			id: crypto.randomUUID(),
			authorId: me,
			body,
			createdAt: new Date().toISOString(),
			author: {
				name: sampleAccount.nickname,
				initials: sampleAccount.nickname.slice(0, 1),
				colour: sampleAccount.accentColour
			}
		});
		return;
	}
	const { error: insertError } = await locals.supabase
		.from('postcard_replies')
		.insert({ postcard_id: id, author_id: me, body });
	if (insertError) dbError(insertError);
}

export async function deletePostcardReply(locals: App.Locals, id: string, replyId: string) {
	const me = myId(locals);
	if (!locals.supabase) {
		const card = await getPostcard(locals, id);
		card.replies = card.replies.filter((reply) => reply.id !== replyId || reply.authorId !== me);
		return;
	}
	const { error: deleteError } = await locals.supabase
		.from('postcard_replies')
		.delete()
		.eq('id', replyId)
		.eq('author_id', me);
	if (deleteError) dbError(deleteError);
}

export type PostcardField = 'body' | 'photo';

export function parsePostcard(form: FormData) {
	const to = String(form.get('to') ?? '');
	const body = String(form.get('body') ?? '').trim();
	const upload = form.get('photo');
	const photo = upload instanceof File && upload.size > 0 ? upload : null;
	pairSmall(form, photo);
	const errors: FieldErrors<PostcardField> = {};
	let message: string | null = null;

	if (body.length > POSTCARD_MAX) errors.body = `Keep it under ${POSTCARD_MAX} characters.`;
	const badPhoto = photoProblem(photo);
	if (badPhoto) errors.photo = badPhoto;
	if (!body && !photo) errors.body = 'Write something or add a photo.';
	if (!to) message = 'Pick who it’s for.';

	return { to, body, photo, errors, message, valid: !message && Object.keys(errors).length === 0 };
}

/**
 * Sends a postcard, with a photo if there is one. The photo goes into the sender's own folder
 * first (they can't write to the other home's), then send_postcard checks it and attaches it.
 */
export async function sendPostcard(
	locals: App.Locals,
	friendId: string,
	{ body, photo }: { body: string; photo: File | null }
) {
	if (!locals.supabase) {
		// Sample mode has no other homes: it's kept as sent, and shows on profiles.
		const friend = sampleFriends.find((each) => each.id === friendId);
		if (!friend) return { message: 'You can only send postcards to friends.', id: null };
		const photoUrl = photo
			? `data:${photo.type};base64,${toBase64(new Uint8Array(await photo.arrayBuffer()))}`
			: null;
		sampleSentPostcards.push({
			id: crypto.randomUUID(),
			authorId: null,
			body,
			photoUrl,
			createdAt: new Date().toISOString(),
			reactions: [],
			replies: [],
			plans: [],
			postcard: {
				profileId: myId(locals),
				toProfileId: friendId,
				name: sampleAccount.nickname,
				initials: sampleAccount.nickname.slice(0, 1),
				colour: sampleAccount.accentColour,
				home: 'home base'
			}
		});
		return { message: null, id: sampleSentPostcards.at(-1)?.id ?? null };
	}

	const supabase = locals.supabase;
	let photoPath: string | null = null;
	if (photo) {
		const path = `${locals.user?.id}/${crypto.randomUUID()}.${photoExtension(photo.type)}`;
		const { error: uploadError } = await supabase.storage
			.from(BUCKET)
			.upload(path, photo, { contentType: photo.type, upsert: false });
		if (uploadError) {
			console.error('[postcards] photo upload', uploadError);
			return { message: 'That photo didn’t upload. Try again.' };
		}
		photoPath = path;
		await uploadSmall(supabase.storage.from(BUCKET), path, photo);
	}

	const { data: sentId, error: sendError } = await supabase.rpc('send_postcard', {
		friend: friendId,
		message: body,
		photo: photoPath
	});
	if (sendError) {
		if (photoPath) await supabase.storage.from(BUCKET).remove(withSmall([photoPath]));
		return { message: friendlyMessage(sendError), id: null };
	}
	return { message: null, id: (sentId as string | null) ?? null };
}

/** A postcard's photo, read with the viewer's own session: only its home and its sender. */
export async function getPostcardPhoto(locals: App.Locals, id: string, small = false) {
	if (!locals.supabase) return null;
	const { data } = await locals.supabase
		.from('postcards')
		.select('photo_path')
		.eq('id', id)
		.maybeSingle();
	if (!data?.photo_path) return null;
	return downloadPhoto(locals.supabase.storage.from(BUCKET), data.photo_path, small);
}

/** Deletes the photos on postcards someone sent to your home (before blocking them). */
export async function removePhotosFrom(locals: App.Locals, profileId: string) {
	if (!locals.supabase) return;
	const { data } = await locals.supabase
		.from('postcards')
		.select('photo_path')
		.eq('from_profile', profileId)
		.eq('to_household', await getHouseholdId(locals))
		.not('photo_path', 'is', null);
	const paths = (data ?? []).map((row) => row.photo_path as string);
	if (paths.length) await locals.supabase.storage.from(BUCKET).remove(withSmall(paths));
}

/** Takes a postcard down for everyone: from the home it went to, or by the person who sent it. */
export async function removePostcard(locals: App.Locals, id: string) {
	if (!locals.supabase) {
		for (const list of [samplePostcards, sampleSentPostcards]) {
			const index = list.findIndex((card) => card.id === id);
			if (index >= 0) list.splice(index, 1);
		}
		return { message: null };
	}
	// The photo first: who may remove it is worked out from the postcard, so it must still exist.
	const { data } = await locals.supabase
		.from('postcards')
		.select('photo_path')
		.eq('id', id)
		.maybeSingle();
	if (data?.photo_path)
		await locals.supabase.storage.from(BUCKET).remove(withSmall([data.photo_path]));
	const { error: deleteError } = await locals.supabase.from('postcards').delete().eq('id', id);
	return { message: deleteError ? friendlyMessage(deleteError) : null };
}

/**
 * Takes back a game postcard whose result couldn't be put on it, so sending it again doesn't leave
 * two. Says what to tell the sender either way.
 */
export async function takeBack(locals: App.Locals, id: string): Promise<{ message: string }> {
	const { message } = await removePostcard(locals, id);
	if (message) console.error('[postcards] take back', message);
	return {
		message: message
			? 'It sent without your result. Take it down from their profile and try again.'
			: 'That didn’t send. Try again.'
	};
}

/** In sample mode, blocking someone also takes their postcards down (the database does it live). */
export function forgetSamplePostcardsFrom(id: string) {
	for (let index = samplePostcards.length - 1; index >= 0; index--)
		if (samplePostcards[index].postcard?.profileId === id) samplePostcards.splice(index, 1);
}
