/** Letterbox's shapes that phones see (letterbox.server.ts makes them). */

export interface PlayerToday {
	id: string;
	name: string;
	initials: string;
	colour: string;
	/** Lives with you (a challenge postcard can't go to them; they see it on the game). */
	atHome: boolean;
	/** A friend in a home, so a challenge postcard can reach them. */
	reachable: boolean;
	played: boolean;
	finished: boolean;
	/** Only once they've shared it. */
	result: { marks: string[]; solved: boolean; hint: boolean } | null;
	/** When they finished, for the order. */
	finishedAt: string | null;
}

/** Today's card: the state of your game, your streak, and how many people you know have played. */
export interface LetterboxCardData {
	number: number;
	state: 'new' | 'playing' | 'won' | 'lost';
	tries: number;
	marks: string[];
	hint: boolean;
	streak: number;
	/** Up to three faces of people you know who've played today, and how many in all. */
	faces: { initials: string; colour: string }[];
	played: number;
	/** Played today: "Next word in 7 hours" is worked out on the phone from this. */
	day: string;
}
