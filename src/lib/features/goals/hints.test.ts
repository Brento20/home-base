import { describe, expect, it } from 'vitest';
import { STEP_MAX } from './goal.js';
import { countsFor, hintsFor, kindOf, suits } from './hints.js';
import { IDEAS } from './ideas.js';

const idea = (id: string) => IDEAS.find((entry) => entry.id === id)!;

describe('hints', () => {
	it('knows what a goal is about, typos and all', () => {
		expect(kindOf('lear lead light glass making')).toBe('craft');
		expect(kindOf('Learn leadlighting')).toBe('craft');
		expect(kindOf('Learn to swim')).toBe('move');
		expect(kindOf('Run a small business')).toBe('work');
		expect(kindOf('Run 5k')).toBe('move');
		expect(kindOf('Learn to cook')).toBe('cook');
		expect(kindOf('Save $5000')).toBe('save');
		expect(kindOf('Drink less')).toBe('drinking');
		expect(kindOf('Go to more live music')).toBeNull();
	});

	it('never offers exercise to a goal that is not about it', () => {
		for (const title of ['lear lead light glass making', 'Go to more live music', 'Learn piano']) {
			const { steps, step, stop } = hintsFor(title);
			expect([...steps, step, stop].join(' ')).not.toMatch(/\b(run|walk|move|km|workout)\b/i);
			expect(countsFor(title, 'taps')).toEqual(['taps']);
		}
		expect(countsFor('Run 5k', 'taps')).toEqual(['taps', 'workouts']);
		// Already set that way: still there, so it can be changed back.
		expect(countsFor('Learn leadlighting', 'workouts')).toEqual(['taps', 'workouts']);
		for (const { title } of IDEAS)
			for (const step of hintsFor(title).steps) expect(step.length).toBeLessThanOrEqual(STEP_MAX);
	});

	it('drops a place to start once another goal is typed over it', () => {
		expect(suits(idea('move'), 'lear lead light glass making')).toBe(false);
		expect(suits(idea('cook'), 'Learn leadlighting at home')).toBe(false);
		expect(suits(idea('learn'), 'lear lead light glass making')).toBe(true);
		expect(suits(idea('move'), 'Run the City2Surf')).toBe(true);
		expect(suits(idea('save'), 'Save up for Japan')).toBe(true);
		expect(suits(idea('save'), 'Japan')).toBe(true);
		expect(suits(idea('save'), 'Learn leadlighting')).toBe(false);
		expect(suits(idea('move'), 'Go to more live music')).toBe(false);
		for (const entry of IDEAS) expect(suits(entry, entry.title)).toBe(true);
	});
});
