import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Need } from './goal.js';

const askWithSearch = vi.fn();
vi.mock('#lib/server/ai.js', async (original) => ({
	jsonIn: (await original<typeof import('#lib/server/ai.js')>()).jsonIn,
	askWithSearch
}));
vi.mock('$app/env/private', () => ({ ANTHROPIC_API_KEY: '', ANTHROPIC_BASE_URL: '' }));
const { addSuggested, canSetPot, costOf, gearLine, needsGear, parseGear } =
	await import('./gear.js');
const { findGear } = await import('./gear.server.js');

const need = (name: string, cents: number | null, got = false): Need => ({ name, cents, got });

describe('what a goal needs', () => {
	it('adds up what is still to get, and nothing they have', () => {
		const gear = [need('Cutter', 3_550), need('Solder', 2_000, true), need('Glass', null)];
		expect(costOf(gear)).toBe(3_600);
		expect(gearLine(gear)).toBe('About $36 still to get');
		expect(gearLine([need('Cutter', 3_500, true)])).toBe('You’ve got the lot');
		expect(canSetPot({ potCents: null }, 3_600)).toBe(true);
		expect(canSetPot({ potCents: 3_600 }, 3_600)).toBe(false);
		expect(canSetPot({ potCents: null }, 0)).toBe(false);
	});

	it('is offered to goals that could need it', () => {
		expect(needsGear('lear lead light glass making')).toBe(true);
		expect(needsGear('Drink less')).toBe(false);
	});

	it('reads the form, and never swaps out what they wrote', () => {
		const form = new FormData();
		form.set('need-0-name', 'Cutter');
		form.set('need-0-price', '$35');
		form.set('need-2-name', 'Glass');
		form.set('need-2-price', 'heaps');
		form.set('need-2-got', 'on');
		const mine = parseGear(form);
		expect(mine).toEqual([need('Cutter', 3_500), need('Glass', null, true)]);
		const both = addSuggested(mine, [need('cutter', 9_900), need('Solder', 2_000)]);
		expect(both).toEqual([...mine, need('Solder', 2_000)]);
	});
});

describe('finding it with AI', () => {
	const home = { timeZone: 'Australia/Sydney', currency: 'AUD' };
	beforeEach(() => askWithSearch.mockReset());

	it('keeps sensible prices and says where they came from', async () => {
		askWithSearch.mockResolvedValue({
			text: 'Here: {"items":[{"name":"Glass cutter","price":35},{"name":"Glass","price":0},{"name":"","price":5},{"name":"Kiln","price":"lots"}]}',
			sources: ['https://www.shop.example/a', 'https://www.shop.example/b', 'nope']
		});
		expect(await findGear('Leadlight', home)).toEqual({
			gear: [need('Glass cutter', 3_500), need('Glass', null), need('Kiln', null)],
			sources: ['shop.example']
		});
	});

	it('lists things one by one, without a kit counted on top', async () => {
		const items = ['Leadlight starter kit', 'Glass cutter', 'Solder', 'Flux'];
		askWithSearch.mockResolvedValue({
			text: JSON.stringify({ items: items.map((name) => ({ name, price: 20 })) }),
			sources: []
		});
		const names = (await findGear('Leadlight', home))?.gear.map((entry) => entry.name);
		expect(names).toEqual(['Glass cutter', 'Solder', 'Flux']);
	});

	it('gives up quietly', async () => {
		askWithSearch.mockResolvedValue({ text: 'Sorry, no idea.', sources: [] });
		expect(await findGear('Leadlight', home)).toBeNull();
		askWithSearch.mockResolvedValue(null);
		expect(await findGear('Leadlight', home)).toBeNull();
	});
});
