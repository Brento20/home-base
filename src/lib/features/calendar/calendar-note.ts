/**
 * The quiet note on a plan whose change here lost to a newer one in Calendar (push.ts). It's for
 * anyone in the home, since whoever made the change may not be the one looking, and it goes after
 * a week or once someone edits the plan again.
 */
import type { Replaced } from './push.js';

export type { Replaced };

const SHOWN_FOR_MS = 7 * 86_400_000;

/** What to say about on the plan now, from its row, or null for nothing. */
export function keptNote(
	replaced: string | null | undefined,
	at: string | null | undefined,
	now = Date.now()
): Replaced | null {
	if ((replaced !== 'edit' && replaced !== 'delete') || !at) return null;
	return now - Date.parse(at) < SHOWN_FOR_MS ? replaced : null;
}
