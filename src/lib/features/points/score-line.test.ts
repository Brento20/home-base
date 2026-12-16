import { describe, expect, it } from 'vitest';
import type { Profile, Score } from '#lib/types.js';
import { scoreParts } from './score-line.js';

const person = (id: string, displayName: string) => ({ id, displayName }) as Profile;
const score = (profileId: string, thisWeek: number) => ({ profileId, thisWeek }) as Score;
const people = [person('b', 'Brenton'), person('c', 'CJ')];

describe('scoreParts', () => {
	it('puts the highest first and calls the reader "you"', () => {
		expect(scoreParts(people, [score('b', 1), score('c', 2)], 'b')).toEqual([
			{ id: 'c', name: 'CJ', points: 2 },
			{ id: 'b', name: 'you', points: 1 }
		]);
	});

	it('capitalises You when you lead', () => {
		expect(scoreParts(people, [score('b', 3), score('c', 2)], 'b')[0].name).toBe('You');
	});

	it('keeps the home’s order on a tie, and counts no score as 0', () => {
		expect(scoreParts(people, [], 'c').map((part) => `${part.name} ${part.points}`)).toEqual([
			'Brenton 0',
			'you 0'
		]);
	});
});
