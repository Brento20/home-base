import { describe, expect, it } from 'vitest';
import { hintsFor } from './hints.js';
import { paceIn } from './pace.js';
import { suggestedParts } from './parts.js';

describe('how often, from the goal itself', () => {
	it('reads a number of things as that many in the year', () => {
		expect(paceIn('Read 24 books')).toEqual({ per: 'year', times: 24, step: 'Finish a book' });
		expect(paceIn('Go to twelve gigs in 2027')).toEqual({
			per: 'year',
			times: 12,
			step: 'Go to a gig'
		});
		expect(paceIn('Go camping four times')).toEqual({
			per: 'year',
			times: 4,
			step: 'Go camping'
		});
	});

	it('reads a month or a week', () => {
		expect(paceIn('Visit Mum every month')).toEqual({ per: 'month', times: 1, step: 'Visit Mum' });
		expect(paceIn('Read 2 books a month')).toEqual({
			per: 'month',
			times: 2,
			step: 'Finish a book'
		});
		expect(paceIn('Call Nan twice a week')).toEqual({ per: 'week', times: 2, step: 'Call Nan' });
	});

	it('leaves anything else alone', () => {
		for (const title of [
			'Read more',
			'Run 5k in March',
			'Lose 10 kilos',
			'Save $5000 this year',
			'Take a week off',
			'Do it once',
			'Drink only once a week',
			'Eat out less, twice a month',
			'Finish year 12',
			'Read ten pages every day',
			'Go to the gym 9 times a week'
		])
			expect(paceIn(title), title).toBeNull();
	});

	it('offers what counts as one, and no stages to get through', () => {
		expect(hintsFor('Read 24 books').steps).toEqual(['Finish a book']);
		expect(suggestedParts('Read 24 books')).toEqual([]);
	});
});
