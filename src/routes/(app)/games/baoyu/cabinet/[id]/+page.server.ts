import { error, redirect } from '@sveltejs/kit';
import { cabinetEntry } from '#lib/features/mahjong/cabinet.server.js';
import { myCollection } from '#lib/features/mahjong/mahjong.server.js';
import { TILES, isTileId, tileById } from '#lib/features/mahjong/tiles.js';
import type { PageServerLoad } from './$types';

/**
 * A treasure's story, from the Jade Cabinet, for a tile you've collected and turned over. One
 * you don't have yet stays closed (no name, no story); one still face down opens its reveal.
 */
export const _read = (async ({ locals, params }) => {
	if (!isTileId(params.id)) error(404, 'That treasure doesn’t exist.');
	const tile = tileById(params.id)!;
	const collection = await myCollection(locals);
	const found = collection.find((award) => award.tileId === params.id && award.kind === 'new');
	if (!found) return { locked: true as const, family: tile.family, rank: tile.rank };
	if (!found.revealedAt) redirect(303, '/games/baoyu');
	const entry = await cabinetEntry(params.id);
	if (!entry) error(404, 'That treasure doesn’t exist.');
	// The next treasure you can read, in the cabinet's order (round again at the end), if any.
	const readable = new Set(
		collection.filter((a) => a.kind === 'new' && a.revealedAt).map((a) => a.tileId)
	);
	const at = TILES.findIndex((t) => t.id === params.id);
	const next = [...TILES.slice(at + 1), ...TILES.slice(0, at)].find((t) => readable.has(t.id));
	return {
		locked: false as const,
		entry,
		face: tile.face,
		discovered: found.gameDate,
		next: next
			? { id: next.id, name: (await cabinetEntry(next.id))?.name.english ?? 'Next tile' }
			: null
	};
}) satisfies PageServerLoad;
