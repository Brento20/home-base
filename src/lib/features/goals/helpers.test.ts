import { describe, expect, it } from 'vitest';
import { parseGoalForm } from './form.js';
import { amountsIn, keptOf, potOf, themeOf } from './helpers.js';
import { IDEAS } from './ideas.js';

const pot = (cents: number[], today: string) =>
	potOf(
		{
			potCents: 500_000,
			year: 2027,
			startsOn: '2027-01-01',
			savings: cents.map((amount, index) => ({
				id: String(index),
				cents: amount,
				on: '2027-01-02'
			}))
		},
		today
	);

describe('the savings pot', () => {
	it('says what a week gets there, from the day it starts', () => {
		expect(pot([], '2026-12-29')).toMatchObject({ saved: 0, left: 500_000, weekly: 9_600 });
	});
	it('counts what was taken out, and stops asking at the end', () => {
		expect(pot([100_000, -20_000], '2027-12-25')).toMatchObject({ saved: 80_000, weekly: null });
		expect(pot([600_000], '2027-06-01')).toMatchObject({ left: 0, part: 1, weekly: null });
	});
	it('is only there when asked for', () => {
		expect(
			potOf({ potCents: null, savings: [], year: 2027, startsOn: '2027-01-01' }, '')
		).toBeNull();
		expect(keptOf({ keptCents: null, days: ['2027-01-02'] })).toBeNull();
		expect(keptOf({ keptCents: 8_000, days: ['2027-01-02', '2027-01-09'] })).toBe(16_000);
	});
});

describe('support', () => {
	const of = (title: string, step = '') => themeOf({ title, step });
	it('comes with drinking and mental health goals, and not with water', () => {
		expect(of('Drink a bit less')).toBe('drinking');
		expect(of('Go sober till Easter')).toBe('drinking');
		expect(of('Drink more water')).toBeNull();
		expect(of('Look after my mental health')).toBe('mind');
		expect(of('Swim a kilometre', 'Swim ten laps')).toBeNull();
	});
	it('knows the places to start', () => {
		const themes = Object.fromEntries(IDEAS.map((idea) => [idea.id, themeOf(idea)]));
		expect(themes).toMatchObject({ drinking: 'drinking', mind: 'mind', nights: null, move: null });
	});
});

describe('amounts', () => {
	it('reads what someone typed', () => {
		expect(amountsIn('save $5,000, or 5k, by the 1st')).toEqual([500_000, 500_000, 100]);
	});
	it('turns the money questions into cents, or says so', () => {
		const form = new FormData();
		for (const [name, value] of Object.entries({
			title: 'Save',
			step: 'Put some away',
			times: '1'
		}))
			form.set(name, value);
		expect(parseGoalForm(form).input).toMatchObject({ potCents: null, keptCents: null });
		form.set('pot', '5,000');
		form.set('kept', '80');
		expect(parseGoalForm(form)).toMatchObject({
			valid: true,
			input: { potCents: 500_000, keptCents: 8_000 }
		});
		form.set('pot', 'heaps');
		expect(parseGoalForm(form).errors.pot).toBeTruthy();
	});
});
