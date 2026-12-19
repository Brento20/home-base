import { describe, expect, it } from 'vitest';
import { isVibe, suggestVibe, vibeCss, VIBES } from './vibes.js';

describe('suggestVibe', () => {
	it('reads the vibe from the plan’s name', () => {
		expect(suggestVibe('Anniversary dinner')).toEqual({ vibe: 'date', word: 'anniversary' });
		expect(suggestVibe('Backyard BBQ')).toEqual({ vibe: 'party', word: 'bbq' });
		expect(suggestVibe('Chris’s birthday')).toEqual({ vibe: 'celebrate', word: 'birthday' });
		expect(suggestVibe('Bondi beach day')?.vibe).toBe('chill');
		expect(suggestVibe('Blue Mountains hike')?.vibe).toBe('adventure');
	});

	it('takes a celebration over drinks, and a date over dinner', () => {
		expect(suggestVibe('Birthday drinks')?.vibe).toBe('celebrate');
		expect(suggestVibe('Date night dinner')?.vibe).toBe('date');
	});

	it('says nothing for an everyday plan', () => {
		expect(suggestVibe('Dentist')).toBeNull();
		expect(suggestVibe('Pick up the car')).toBeNull();
		// Whole words only: "update" isn't a date.
		expect(suggestVibe('Update the budget')).toBeNull();
	});
});

describe('vibes', () => {
	it('knows its own names', () => {
		expect(isVibe('party')).toBe(true);
		expect(isVibe('rave')).toBe(false);
		expect(isVibe(null)).toBe(false);
	});

	it('writes every look for both modes, on the page and on a card', () => {
		const css = vibeCss();
		for (const vibe of [...VIBES.map((entry) => entry.id), 'surprise'])
			for (const mode of ['dark', 'light']) {
				expect(css).toContain(`:root:root[data-mode='${mode}'][data-vibe='${vibe}']{`);
				expect(css).toContain(`:root[data-mode='${mode}'] [data-vibe='${vibe}']{`);
			}
		expect(css).not.toContain('undefined');
	});
});
