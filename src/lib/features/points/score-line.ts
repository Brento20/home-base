import type { Profile, Score } from '#lib/types.js';

export interface ScorePart {
	id: string;
	/** "you" for the person reading, else their name; "You" when it leads the line. */
	name: string;
	points: number;
}

/**
 * Today's scores line, in words: this week's points, highest first (a tie keeps the home's
 * order), so "CJ 2, you 1" reads like the scoreboard it opens.
 */
export function scoreParts(people: Profile[], scores: Score[], me: string): ScorePart[] {
	const weekOf = (id: string) => scores.find((score) => score.profileId === id)?.thisWeek ?? 0;
	return people
		.map((person, order) => ({ person, order, points: weekOf(person.id) }))
		.sort((a, b) => b.points - a.points || a.order - b.order)
		.map(({ person, points }, index) => ({
			id: person.id,
			name: person.id === me ? (index === 0 ? 'You' : 'you') : person.displayName,
			points
		}));
}
