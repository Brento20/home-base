import { describe, expect, it } from 'vitest';
import { sameEvent } from './lookalike.js';

const at4 = '2026-12-22T05:00:00.000Z';
const plan = {
	title: 'Twilight Christmas Market',
	location: 'Carriageworks, 245 Wilson St, Eveleigh',
	startsAt: at4,
	allDay: false
};

describe('sameEvent', () => {
	it('matches the same thing written twice', () => {
		expect(
			sameEvent(plan, {
				title: 'Twilight Markets',
				location: 'Carriageworks, 245 Wilson St, Eveleigh NSW 2015',
				startsAt: '2026-12-22T05:00:00Z',
				allDay: false
			})
		).toBe(true);
		expect(sameEvent({ ...plan, location: '' }, { ...plan, title: 'twilight market' })).toBe(true);
		expect(
			sameEvent({ ...plan, title: 'Café Sydney' }, { ...plan, title: 'cafe sydney lunch' })
		).toBe(true);
	});

	it('keeps different things apart', () => {
		expect(sameEvent(plan, { ...plan, startsAt: '2026-12-22T05:30:00Z' })).toBe(false);
		expect(sameEvent(plan, { ...plan, title: 'Dinner with Sam' })).toBe(false);
		expect(sameEvent(plan, { ...plan, location: 'The Rocks Markets' })).toBe(false);
		expect(sameEvent(plan, { ...plan, allDay: true })).toBe(false);
		// "with" and "the" say nothing.
		expect(
			sameEvent(
				{ ...plan, title: 'Drinks with the team' },
				{ ...plan, title: 'Lunch with the kids' }
			)
		).toBe(false);
	});
});
