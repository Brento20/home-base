/** Baoyu's card on Today, as phones see it (card.server.ts makes it). */

export type BaoyuState = 'ready' | 'playing' | 'waiting' | 'revealed';

export interface BaoyuCardData {
	/**
	 * Ready (nothing started today), playing (a game on the table, today's or yesterday's still
	 * unfinished), waiting (a treasure earned and not yet turned over) or revealed (today's turned
	 * over). "Saving your game…" is the phone's own state, from a finish it couldn't send.
	 */
	state: BaoyuState;
	/** The game on the table, while playing. */
	game: { id: string; round: number; flips: number; older: boolean } | null;
	/** Today's treasure, once it's turned over: its picture, name and story. */
	treasure: { id: string; english: string; kind: 'new' | 'familiar' } | null;
	collected: number;
	/** When the next game opens, with the database's clock and the home's zone for its words. */
	nextOpening: string;
	now: string;
	zone: string;
	/** Up to three faces of people you know who've finished their game today, and how many. */
	faces: { initials: string; colour: string }[];
	played: number;
}

/** What the state needs from the day's status (MahjongStatus in mahjong.server.ts). */
interface DayStatus {
	session: { status: 'playing' | 'complete' | 'retired' } | null;
	olderSession: unknown;
	award: { revealedAt: string | null } | null;
	unseen: unknown[];
}

/** The card's state from the day's status: a waiting treasure first, then a game on the table. */
export function baoyuState(status: DayStatus): BaoyuState {
	if (status.unseen.length || (status.award && !status.award.revealedAt)) return 'waiting';
	if (status.session?.status === 'playing' || status.olderSession) return 'playing';
	if (status.award) return 'revealed';
	return 'ready';
}

/** Where a finish the phone couldn't send waits (the game page writes it, Today's card retries). */
export const UNSAVED_KEY = 'hb-baoyu-unsaved';

export interface UnsavedFinish {
	game: string;
	flips: number;
}

export function readUnsaved(): UnsavedFinish | null {
	try {
		const value = JSON.parse(localStorage.getItem(UNSAVED_KEY) ?? 'null') as UnsavedFinish | null;
		return value && typeof value.game === 'string' && typeof value.flips === 'number'
			? value
			: null;
	} catch {
		return null;
	}
}

export function writeUnsaved(value: UnsavedFinish | null) {
	try {
		if (value) localStorage.setItem(UNSAVED_KEY, JSON.stringify(value));
		else localStorage.removeItem(UNSAVED_KEY);
	} catch {
		// Storage off: the game page still has its own copy.
	}
}
