import { describe, expect, it } from 'vitest';
import { proteinsIn } from './recipe-page.js';

describe('proteinsIn', () => {
	it('finds lamb and goat', () => {
		expect(proteinsIn(['4 lamb shanks', '1 onion, diced'])).toEqual(['lamb']);
		expect(proteinsIn(['500 g lamb mince'])).toEqual(['lamb']);
		expect(proteinsIn(['500 g pork mince'])).toEqual(['pork']);
		expect(proteinsIn(['500 g mince'])).toEqual(['beef']);
		expect(proteinsIn(['1 kg mutton, cubed'])).toEqual(['lamb']);
		expect(proteinsIn(['1 kg goat, on the bone, cut into pieces'])).toEqual(['goat']);
	});

	it("doesn't count goat's cheese, goat milk or lamb's lettuce", () => {
		expect(proteinsIn(['100 g goat’s cheese, crumbled'])).toEqual(['dairy']);
		expect(proteinsIn(["50 g goat's cheese"])).toEqual(['dairy']);
		expect(proteinsIn(['200 ml goat milk'])).toEqual([]);
		expect(proteinsIn(['A handful of lamb’s lettuce'])).toEqual([]);
	});
});
