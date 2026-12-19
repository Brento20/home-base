import { describe, expect, it } from 'vitest';
import {
	distribution,
	finishLine,
	hintPosition,
	inWordList,
	keyStates,
	markGuess,
	nextWordAt,
	puzzleDay,
	scoreText,
	streaks,
	untilNext,
	wordAt
} from './game.js';

describe('markGuess', () => {
	it('marks right spots, wrong spots and misses', () => {
		expect(markGuess('house', 'spark')).toBe('aaapa');
		expect(markGuess('stair', 'spark')).toBe('cacap');
		expect(markGuess('spark', 'spark')).toBe('ccccc');
	});

	it('counts a doubled letter only as often as the answer has it', () => {
		// One E in the answer: the right-spot E counts, the other doesn't.
		expect(markGuess('geese', 'those')).toBe('aaacc');
		expect(markGuess('llama', 'hello')).toBe('ppaaa');
		expect(markGuess('eerie', 'tease')).toBe('acaac');
		expect(markGuess('speed', 'abide')).toBe('aapap');
	});
});

describe('word lists', () => {
	const list = 'applebeachcraneshitezebra';
	it('finds words by binary search', () => {
		expect(inWordList(list, 'crane')).toBe(true);
		expect(inWordList(list, 'shite')).toBe(true);
		expect(inWordList(list, 'zebra')).toBe(true);
		expect(inWordList(list, 'apple')).toBe(true);
		expect(inWordList(list, 'brick')).toBe(false);
		expect(inWordList(list, 'CRANE')).toBe(false);
		expect(inWordList(list, 'cran')).toBe(false);
		expect(wordAt(list, 2)).toBe('crane');
	});
});

describe('keyStates', () => {
	it('keeps each letter’s best mark', () => {
		const states = keyStates(['stair', 'scarf'], ['cacap', 'cacca']);
		expect(states).toMatchObject({ s: 'c', t: 'a', a: 'c', r: 'c', c: 'a', f: 'a', i: 'a' });
	});
});

describe('puzzle day', () => {
	it('turns over at 2am Sydney time', () => {
		// 1:59am and 2:01am AEDT (UTC+11) on 20 December.
		expect(puzzleDay(new Date('2026-12-19T14:59:00Z'))).toBe('2026-12-19');
		expect(puzzleDay(new Date('2026-12-19T15:01:00Z'))).toBe('2026-12-20');
		// Winter (AEST, UTC+10).
		expect(puzzleDay(new Date('2027-06-14T15:59:00Z'))).toBe('2027-06-14');
		expect(puzzleDay(new Date('2027-06-14T16:00:00Z'))).toBe('2027-06-15');
	});

	it('knows when the next word lands', () => {
		expect(nextWordAt(new Date('2026-12-19T06:00:00Z')).toISOString()).toBe(
			'2026-12-19T15:00:00.000Z'
		);
		expect(nextWordAt(new Date('2027-06-14T06:00:00Z')).toISOString()).toBe(
			'2027-06-14T16:00:00.000Z'
		);
		expect(untilNext(new Date('2026-12-19T08:00:00Z'))).toBe('7 hours');
		expect(untilNext(new Date('2026-12-19T14:30:00Z'))).toBe('30 minutes');
	});
});

describe('hintPosition', () => {
	it('picks an unsolved spot, a letter not seen yet first', () => {
		// SPARK after STAIR (S, A right; R elsewhere): K at 4 hasn't been seen, P at 1 hasn't either.
		expect(hintPosition('spark', ['stair'], ['cacap'])).toBe(1);
		// After SCARF too: only P (1) and K (4) are left.
		expect(hintPosition('spark', ['stair', 'scarf'], ['cacap', 'cacca'])).toBe(1);
		expect(hintPosition('spark', ['spark'], ['ccccc'])).toBeNull();
	});
});

describe('results', () => {
	it('says how it went', () => {
		expect(finishLine({ solved: true, guesses: ['a', 'b', 'c', 'd'], hint: null })).toEqual({
			title: 'In four.',
			note: 'Nice one.'
		});
		expect(finishLine({ solved: true, guesses: ['a', 'b', 'c'], hint: 'clue' }).note).toBe(
			'Lovely work. With a hint.'
		);
		expect(finishLine({ solved: false, guesses: [], hint: null }).title).toBe('Not today.');
		expect(scoreText({ solved: true, guesses: ['a', 'b', 'c'] })).toBe('3/6');
		expect(scoreText({ solved: false, guesses: Array(6).fill('x') })).toBe('X/6');
	});

	it('counts days in a row, and the longest run', () => {
		const results = [
			{ day: '2026-12-14', solved: true, tries: 3 },
			{ day: '2026-12-15', solved: true, tries: 4 },
			{ day: '2026-12-16', solved: false, tries: 6 },
			{ day: '2026-12-17', solved: true, tries: 4 },
			{ day: '2026-12-18', solved: true, tries: 2 }
		];
		// Today not played yet: the run up to yesterday still counts.
		expect(streaks(results, '2026-12-19')).toEqual({ current: 2, longest: 2 });
		expect(
			streaks([...results, { day: '2026-12-19', solved: true, tries: 5 }], '2026-12-19')
		).toEqual({
			current: 3,
			longest: 3
		});
		expect(streaks(results, '2026-12-21').current).toBe(0);
		expect(distribution(results)).toEqual([0, 1, 1, 2, 0, 0]);
	});
});
