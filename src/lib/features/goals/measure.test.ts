import { describe, expect, it } from 'vitest';
import type { Goal, Mark } from './goal.js';
import {
	arrived,
	changeLine,
	measuresFor,
	monthChange,
	parseMark,
	parseMarkForm,
	parseMeasure
} from './measure.js';

const mark = (on: string, value: number): Mark => ({ id: on, on, value, note: '' });
const km = { kind: 'number', what: 'Km without stopping', to: 5 } as const;
const formOf = (fields: Record<string, string>) => {
	const form = new FormData();
	for (const [name, value] of Object.entries(fields)) form.set(name, value);
	return form;
};

describe('keeping track', () => {
	it('starts from what suits, and never offers weight, food or drinks', () => {
		expect(measuresFor('Run 5k')).toMatchObject({ kind: 'number' });
		expect(measuresFor('Run 5k').numbers[0]).toBe('Km without stopping');
		for (const title of ['Lose 10 kilos', 'Drink less', 'Be more patient', 'Get pregnant'])
			expect(measuresFor(title), title).toEqual({ kind: 'feeling', numbers: [] });
		expect(measuresFor('Read 24 books').numbers).not.toContain('Books finished');
		expect(measuresFor('Get a tattoo').numbers).toHaveLength(1);
	});

	it('reads numbers and feelings', () => {
		expect(parseMark('1,200', 'number')).toBe(1200);
		expect(parseMark('2.5', 'number')).toBe(2.5);
		for (const text of ['', 'lots', '-3', '99999999']) expect(parseMark(text, 'number')).toBeNull();
		expect(parseMark('5', 'feeling')).toBe(5);
		expect(parseMark('6', 'feeling')).toBeNull();
		expect(parseMark('0', 'feeling')).toBeNull();
	});

	it('checks the forms', () => {
		expect(parseMeasure(formOf({ kind: 'number', what: '' })).errors.what).toBeTruthy();
		expect(parseMeasure(formOf({ kind: 'number', what: 'Km', to: 'x' })).errors.to).toBeTruthy();
		expect(parseMeasure(formOf({ kind: 'feeling', what: '', to: '4' }))).toEqual({
			measure: { kind: 'feeling', what: 'How it’s going', to: null },
			errors: {}
		});
		expect(parseMarkForm(formOf({ value: '3' }), 'number', '2027-03-01').mark.on).toBe(
			'2027-03-01'
		);
		expect(
			parseMarkForm(formOf({ value: '3', on: '2027-03-02' }), 'number', '2027-03-01').errors.on
		).toBeTruthy();
	});

	it('says what changed, not whether it is good', () => {
		const marks = [mark('2027-01-02', 2), mark('2027-02-20', 3.5), mark('2027-03-05', 5)];
		expect(changeLine(km, marks)).toBe('Up 3 since January');
		expect(changeLine(km, marks.slice(0, 1))).toBe('Your starting point');
		expect(changeLine({ kind: 'feeling', what: '', to: null }, [marks[0], marks[2]])).toBe(
			'From Meh to Great since January'
		);
		expect(arrived(km, marks)).toBe(true);
		expect(arrived(km, marks.slice(0, 2))).toBe(false);
		// Heading down counts too.
		expect(arrived({ ...km, to: 1 }, [mark('2027-01-02', 4), mark('2027-02-02', 1)])).toBe(true);
	});

	it('has a line for the look back', () => {
		const goal = {
			measure: km,
			marks: [mark('2027-02-20', 3.5), mark('2027-01-02', 2)]
		} as unknown as Goal;
		expect(monthChange(goal, '2027-02-01')).toBe('Km without stopping: from 2 to 3.5.');
		expect(monthChange(goal, '2027-03-01')).toBeNull();
	});
});
