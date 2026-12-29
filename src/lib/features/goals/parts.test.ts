import { describe, expect, it } from 'vitest';
import { parseGoalForm } from './form.js';
import { PART_MAX, STEP_MAX } from './goal.js';
import { finishPart, isSaving, nowPart, suggestedParts } from './parts.js';

describe('breaking a goal down', () => {
	it('suggests parts that suit it, and none where stages would be pressure', () => {
		expect(suggestedParts('lear lead light glass making').map((entry) => entry.title)).toEqual([
			'Do some research',
			'Save up for materials',
			'Design something small',
			'Make it'
		]);
		expect(suggestedParts('Build a cubby')).toHaveLength(4);
		expect(suggestedParts('Drink less')).toEqual([]);
		for (const title of ['Leadlight', 'Learn piano', 'Run 5k', 'My own business', 'Anything'])
			for (const { title: name, step } of suggestedParts(title)) {
				expect(name.length).toBeLessThanOrEqual(PART_MAX);
				expect(step.length).toBeLessThanOrEqual(STEP_MAX);
			}
	});

	it('moves the step on with the part, and back with their own wording', () => {
		const start = { parts: suggestedParts('Leadlight'), step: 'Watch two how-tos' };
		const next = finishPart(start, 0, '2027-02-01');
		expect(nowPart(next.parts)).toBe(1);
		expect(next.step).toBe('Put some money away');
		expect(isSaving(next.parts[1])).toBe(true);
		expect(finishPart(next, 0, null).step).toBe('Watch two how-tos');
		// A later one done early changes nothing about now.
		expect(finishPart(start, 2, '2027-02-01').step).toBe('Watch two how-tos');
		// The last one done leaves the step be, and so does a part without one.
		const last = { parts: [{ title: 'Make it', step: '', doneOn: null }], step: 'Cut glass' };
		expect(finishPart(last, 0, '2027-02-01').step).toBe('Cut glass');
	});

	it('reads them from the form, leaving out the blank ones', () => {
		const form = new FormData();
		for (const [title, step, done] of [
			['Research', 'Read', '2027-01-04'],
			[' ', '', ''],
			['Make', 'x'.repeat(200), 'nonsense']
		]) {
			form.append('part', title);
			form.append('partStep', step);
			form.append('partDone', done);
		}
		expect(parseGoalForm(form).input.parts).toEqual([
			{ title: 'Research', step: 'Read', doneOn: '2027-01-04' },
			{ title: 'Make', step: 'x'.repeat(STEP_MAX), doneOn: null }
		]);
	});
});
