import { beforeEach, describe, expect, it, vi } from 'vitest';

const askForJson = vi.fn();
vi.mock('#lib/server/ai.js', () => ({ askForJson }));
const { draftGoal } = await import('./builder.server.js');

const answer = {
	title: 'Save up',
	step: 'Put some away',
	times: 1,
	milestone: '',
	saving: 0,
	nightCost: 0,
	money: false,
	care: false
};

describe('the goal helper', () => {
	beforeEach(() => askForJson.mockReset());

	it('keeps the figures someone typed, and asks about money', async () => {
		askForJson.mockResolvedValue({ ...answer, saving: 5000, nightCost: 80 });
		expect(await draftGoal('Save $5k, nights out cost me 80')).toMatchObject({
			potCents: 500_000,
			keptCents: 8_000,
			money: true
		});
	});

	it('drops a figure the AI made up', async () => {
		askForJson.mockResolvedValue({ ...answer, saving: 10_000, money: true });
		expect(await draftGoal('Save some money')).toMatchObject({ potCents: null, money: true });
	});

	it('hands over to a person rather than a goal when it sounds serious', async () => {
		askForJson.mockResolvedValue({ ...answer, title: '', step: '', care: true });
		expect(await draftGoal('…')).toBe('care');
	});
});
