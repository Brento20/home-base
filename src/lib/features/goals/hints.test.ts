import { describe, expect, it } from 'vitest';
import { STEP_MAX } from './goal.js';
import { needsGear } from './gear.js';
import { countsFor, hintsFor, kindOf, ownStep, suits } from './hints.js';
import { IDEAS } from './ideas.js';
import { suggestedParts } from './parts.js';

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
		expect(kindOf('Go to more live music')).toBe('out');
		expect(kindOf('Write a book')).toBe('write');
		expect(kindOf('Cook less')).toBe('ease');
		expect(kindOf('Quit smoking')).toBe('quit');
		expect(kindOf('Quit my job')).toBe('job');
		expect(kindOf('Stop buying clothes')).toBe('spend');
		expect(kindOf('Pay off my credit card')).toBe('spend');
		expect(kindOf('Lose 10 kilos')).toBe('eat');
		expect(kindOf('Less screen time')).toBe('screen');
		expect(kindOf('Visit Mum')).toBe('people');
		expect(kindOf('Knit a scarf for my kids')).toBe('kids');
		expect(kindOf('Clear my inbox')).toBeNull();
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

	it('always has a step to tap, whatever the goal', () => {
		for (const title of [
			'Build a pizza oven',
			'Get a tattoo',
			'zzz',
			'Get a dog',
			'Finish my degree'
		])
			expect(hintsFor(title).steps.length, title).toBeGreaterThan(1);
		// Already something to do, so it's its own step.
		expect(hintsFor('Play more board games').steps[0]).toBe('Play board games');
		expect(hintsFor('Call my sister every week').steps[0]).toBe('Call my sister');
		// Too big, or a place rather than something to pop out and do.
		for (const title of ['Go to Greece', 'Go on a trip', 'Take up running', 'Do better'])
			expect(ownStep(title), title).toBeNull();
		// Somewhere to be, not something to sit down to.
		expect(hintsFor('Be more patient').steps).toEqual(hintsFor('Learn to say no').steps);
	});

	it('goes gently with some', () => {
		expect(kindOf('Get pregnant')).toBe('baby');
		for (const title of [
			'Get pregnant',
			'Be more patient',
			'Get over my ex',
			'Recover from surgery'
		]) {
			expect(suggestedParts(title), title).toEqual([]);
			expect(needsGear(title), title).toBe(false);
		}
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
