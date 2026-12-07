/**
 * Whether a plan made in home base and an event coming in from a calendar are the same thing,
 * written twice: "Twilight Christmas Market" added in home base, and "Twilight Markets" in the
 * shared calendar, both at 4 pm at Carriageworks. Then the event takes over the plan (its guests
 * and history stay) rather than showing twice.
 *
 * Careful by design: the same start (to the minute), both all-day or both not, a word of the
 * title in common, and no clash of places. Two different things at the same time and place
 * rarely share a word of their names.
 */

export interface Lookalike {
	title: string;
	location: string;
	startsAt: string;
	allDay: boolean;
}

/** Words too common in plan names to say two are the same. */
const COMMON = new Set([
	'with',
	'from',
	'into',
	'your',
	'this',
	'that',
	'plus',
	'some',
	'time',
	'day',
	'the',
	'and'
]);

/** A title's telling words: lower case, four letters or more, plurals folded. */
function words(title: string) {
	return new Set(
		title
			.toLowerCase()
			.normalize('NFKD')
			.replace(/\p{M}/gu, '')
			.split(/[^\p{L}\p{N}]+/u)
			.filter((word) => word.length >= 4 && !COMMON.has(word))
			.map((word) => word.replace(/(es|s)$/, ''))
	);
}

/** A place's first part ("Carriageworks" of "Carriageworks, 245 Wilson St"), or ''. */
const placeOf = (location: string) => location.split(',')[0].trim().toLowerCase();

export function sameEvent(a: Lookalike, b: Lookalike) {
	if (a.allDay !== b.allDay) return false;
	if (Date.parse(a.startsAt) !== Date.parse(b.startsAt)) return false;
	const [placeA, placeB] = [placeOf(a.location), placeOf(b.location)];
	if (placeA && placeB && placeA !== placeB) return false;
	const theirs = words(b.title);
	return [...words(a.title)].some((word) => theirs.has(word));
}
