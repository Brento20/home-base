/**
 * Letterbox's rules, with nothing server-only in them: marking a guess, the keyboard's colours,
 * which puzzle day it is (a new word at 2am Sydney time, for everyone), the letter a hint shows,
 * and the numbers on the stats page. The answer itself only ever lives on the server
 * (letterbox.server.ts); a phone gets marks.
 */

export const WORD_LENGTH = 5;
export const TRIES = 6;
/** A hint is offered once two guesses haven't got it: from the third go. */
export const HINT_AFTER = 2;
/** Everyone's word changes at the same moment: 2am in Sydney. */
export const PUZZLE_ZONE = 'Australia/Sydney';
export const ROLL_HOUR = 2;

/** c: right letter, right spot. p: in the word, somewhere else. a: not in it. */
export type Mark = 'c' | 'p' | 'a';
export type Hint = 'clue' | 'letter';

/** One person's go at one day's word, as a phone sees it (never the answer until it's over). */
export interface Play {
	number: number;
	guesses: string[];
	/** One string of marks per guess: "cpaac". */
	marks: string[];
	solved: boolean;
	finished: boolean;
	hint: Hint | null;
	/** A letter hint: which position (0 to 4) and its letter. */
	revealed: { position: number; letter: string } | null;
	/** Shared with friends and the home: they see the grid and score, never the letters. */
	shared: boolean;
}

/** Marks a guess against the answer, the usual way: right spots first, then each letter at most as often as the answer has it. */
export function markGuess(guess: string, answer: string): string {
	const marks: Mark[] = Array(WORD_LENGTH).fill('a');
	const left: Record<string, number> = {};
	for (let i = 0; i < WORD_LENGTH; i++) {
		if (guess[i] === answer[i]) marks[i] = 'c';
		else left[answer[i]] = (left[answer[i]] ?? 0) + 1;
	}
	for (let i = 0; i < WORD_LENGTH; i++) {
		if (marks[i] === 'c') continue;
		if (left[guess[i]]) {
			marks[i] = 'p';
			left[guess[i]] -= 1;
		}
	}
	return marks.join('');
}

/** Is `word` in a list of five-letter words run together in alphabetical order? */
export function inWordList(list: string, word: string): boolean {
	if (!/^[a-z]{5}$/.test(word)) return false;
	let low = 0;
	let high = list.length / WORD_LENGTH - 1;
	while (low <= high) {
		const middle = (low + high) >> 1;
		const at = list.slice(middle * WORD_LENGTH, middle * WORD_LENGTH + WORD_LENGTH);
		if (at === word) return true;
		if (at < word) low = middle + 1;
		else high = middle - 1;
	}
	return false;
}

/** The nth word of such a list. */
export const wordAt = (list: string, index: number) =>
	list.slice(index * WORD_LENGTH, index * WORD_LENGTH + WORD_LENGTH);

/** What the keyboard shows for each letter tried: the best mark it's had. */
export function keyStates(guesses: string[], marks: string[]): Record<string, Mark> {
	const rank: Record<Mark, number> = { a: 1, p: 2, c: 3 };
	const states: Record<string, Mark> = {};
	guesses.forEach((guess, row) => {
		for (let i = 0; i < guess.length; i++) {
			const mark = marks[row]?.[i] as Mark | undefined;
			if (!mark) continue;
			const was = states[guess[i]];
			if (!was || rank[mark] > rank[was]) states[guess[i]] = mark;
		}
	});
	return states;
}

/** Year, month, day, hour and minute on Sydney's clock at an instant. */
function sydneyClock(instant: Date) {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat('en-AU', {
			timeZone: PUZZLE_ZONE,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			hourCycle: 'h23'
		})
			.formatToParts(instant)
			.map((part) => [part.type, part.value])
	);
	return {
		date: `${parts.year}-${parts.month}-${parts.day}`,
		hour: Number(parts.hour),
		minute: Number(parts.minute)
	};
}

/** Which day's word is out at `now`: Sydney's date, counting from 2am. */
export function puzzleDay(now = new Date()): string {
	return sydneyClock(new Date(now.getTime() - ROLL_HOUR * 3_600_000)).date;
}

/** When the next word comes out (2am Sydney), for "Next word in 7 hours". */
export function nextWordAt(now = new Date()): Date {
	const day = puzzleDay(now);
	const [year, month, date] = day.split('-').map(Number);
	// 2am the day after the current puzzle day, Sydney time: try both of Sydney's offsets.
	for (const offsetHours of [11, 10]) {
		const guess = new Date(Date.UTC(year, month - 1, date + 1, ROLL_HOUR - offsetHours));
		const clock = sydneyClock(guess);
		if (clock.hour === ROLL_HOUR && clock.minute === 0) return guess;
	}
	return new Date(Date.UTC(year, month - 1, date + 1, ROLL_HOUR - 10));
}

/** "7 hours", "45 minutes": how long until the next word. */
export function untilNext(now = new Date()): string {
	const minutes = Math.max(1, Math.ceil((nextWordAt(now).getTime() - now.getTime()) / 60_000));
	if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
	const hours = Math.round(minutes / 60);
	return `${hours} hour${hours === 1 ? '' : 's'}`;
}

/**
 * Where a letter hint goes: a spot nobody's got right yet, picking a letter that hasn't turned up
 * at all before one that's been seen in the wrong spot (more help either way). Null when every
 * spot is already known.
 */
export function hintPosition(answer: string, guesses: string[], marks: string[]): number | null {
	const known = new Set<number>();
	const seen = new Set<string>();
	guesses.forEach((guess, row) => {
		for (let i = 0; i < WORD_LENGTH; i++) {
			if (marks[row]?.[i] === 'c') known.add(i);
			if (marks[row]?.[i] !== 'a') seen.add(guess[i]);
		}
	});
	const open = [0, 1, 2, 3, 4].filter((i) => !known.has(i));
	if (!open.length) return null;
	return open.find((i) => !seen.has(answer[i])) ?? open[0];
}

const COUNT_WORDS = ['one', 'two', 'three', 'four', 'five', 'six'];
/** "In four." */
export const triesWord = (tries: number) => COUNT_WORDS[tries - 1] ?? String(tries);

/** The finish line, by how it went. */
export function finishLine(play: Pick<Play, 'solved' | 'guesses' | 'hint'>): {
	title: string;
	note: string;
} {
	const tries = play.guesses.length;
	if (!play.solved) return { title: 'Not today.', note: 'Tomorrow’s is a fresh one.' };
	const notes = [
		'First go. Show-off.',
		'Two goes. Unreal.',
		'Lovely work.',
		'Nice one.',
		'Got there.',
		'Phew. Close one.'
	];
	return {
		title: `In ${triesWord(tries)}.`,
		note: play.hint ? `${notes[tries - 1]} With a hint.` : notes[tries - 1]
	};
}

/** "4/6", "X/6", with a hint marked. */
export const scoreText = (play: Pick<Play, 'solved' | 'guesses'>) =>
	`${play.solved ? play.guesses.length : 'X'}/${TRIES}`;

/** A day's result, as kept for the stats. */
export interface DayResult {
	day: string;
	solved: boolean;
	tries: number;
}

const dayBefore = (day: string) => {
	const date = new Date(`${day}T12:00:00Z`);
	date.setUTCDate(date.getUTCDate() - 1);
	return date.toISOString().slice(0, 10);
};

/**
 * Days in a row: solved days back from today (or from yesterday, while today's is still to
 * play), and the longest run ever.
 */
export function streaks(results: DayResult[], today: string): { current: number; longest: number } {
	const solved = new Set(results.filter((result) => result.solved).map((result) => result.day));
	let current = 0;
	let day = solved.has(today) ? today : dayBefore(today);
	while (solved.has(day)) {
		current += 1;
		day = dayBefore(day);
	}
	let longest = 0;
	let run = 0;
	let previous: string | null = null;
	for (const result of [...results].sort((a, b) => a.day.localeCompare(b.day))) {
		run = result.solved ? (previous && dayBefore(result.day) === previous ? run + 1 : 1) : 0;
		previous = result.solved ? result.day : null;
		longest = Math.max(longest, run);
	}
	return { current, longest: Math.max(longest, current) };
}

/** How many days took one try, two tries… six (solved days only). */
export function distribution(results: DayResult[]): number[] {
	const counts = Array(TRIES).fill(0);
	for (const result of results) if (result.solved) counts[result.tries - 1] += 1;
	return counts;
}
