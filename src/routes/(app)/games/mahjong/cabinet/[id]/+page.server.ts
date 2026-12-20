import { error, redirect } from '@sveltejs/kit';
import { cabinetEntry, faceDrawing } from '#lib/features/mahjong/cabinet.server.js';
import { myCollection } from '#lib/features/mahjong/mahjong.server.js';
import { isTileId, tileById } from '#lib/features/mahjong/tiles.js';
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
	if (!found.revealedAt) redirect(303, '/games/mahjong');
	const [entry, drawing] = await Promise.all([cabinetEntry(params.id), faceDrawing(tile.face)]);
	if (!entry) error(404, 'That treasure doesn’t exist.');
	return { locked: false as const, entry, drawing: drawing ?? null, discovered: found.gameDate };
}) satisfies PageServerLoad;
