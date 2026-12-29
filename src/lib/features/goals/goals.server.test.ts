import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/** Sample mode's goals, from setting one in December to the first look back. */

vi.mock('$app/env/private', () => ({
	SUPABASE_URL: '',
	SUPABASE_SECRET_KEY: '',
	ANTHROPIC_API_KEY: ''
}));

const {
	checkInGoal,
	createGoal,
	deleteGoal,
	homeGoals,
	myGoals,
	reachGoal,
	removeSaving,
	restGoal,
	saveUp,
	tickGoal,
	updateGoal
} = await import('./goals.server.js');
const { EMPTY_GOAL } = await import('./form.js');

const locals = { supabase: null } as unknown as App.Locals;
const at = (date: string) => vi.setSystemTime(new Date(`${date}T02:00:00Z`));
const input = { ...EMPTY_GOAL, title: 'Swim', step: 'Laps', times: 3, milestone: '500 m' };

describe('a goal through the year', () => {
	beforeAll(() => vi.useFakeTimers());
	afterAll(() => vi.useRealTimers());

	it('is set once, ticked, rested, looked back on and let go', async () => {
		at('2026-12-29');
		expect(await createGoal(locals, input)).toBeNull();
		expect(await createGoal(locals, input)).toMatch(/already got a goal for 2027/);
		const [{ id }] = await myGoals(locals);
		await expect(tickGoal(locals, id, '2026-12-29', true)).rejects.toMatchObject({ status: 400 });

		at('2027-01-05');
		await tickGoal(locals, id, '2027-01-05', true);
		await tickGoal(locals, id, '2027-01-05', true);
		expect((await myGoals(locals))[0].days).toEqual(['2027-01-05']);
		await restGoal(locals, id, true);
		expect((await myGoals(locals))[0].weeksOff).toEqual(['2027-01-04']);

		// Shared only when they say so, and only the outline.
		expect(await homeGoals(locals)).toEqual([]);
		await updateGoal(locals, id, { ...input, shared: true });
		const [seen] = await homeGoals(locals);
		expect(Object.keys(seen).sort()).toEqual(
			['done', 'profileId', 'reached', 'step', 'times', 'title', 'year'].sort()
		);

		at('2027-02-02');
		const answer = { month: '2027-01-01', answer: 'easier', note: '', milestone: null } as const;
		await checkInGoal(locals, id, answer);
		await checkInGoal(locals, id, answer);
		const [after] = await myGoals(locals);
		expect(after.times).toBe(2);
		expect(after.checkIns).toHaveLength(1);

		await reachGoal(locals, id, true);
		expect((await myGoals(locals))[0]).toMatchObject({ reachedOn: '2027-02-02', remindAt: null });
		expect((await homeGoals(locals))[0].reached).toBe(true);
		await reachGoal(locals, id, false);
		expect((await myGoals(locals))[0].reachedOn).toBeNull();

		// A pot: in, out, never below nothing, and never on Home though the goal is shared.
		await updateGoal(locals, id, { ...input, shared: true, potCents: 500_000 });
		expect(await saveUp(locals, id, 10_000)).toBeNull();
		expect(await saveUp(locals, id, -20_000)).toMatch(/isn’t that much/);
		expect(await saveUp(locals, id, -4_000)).toBeNull();
		const [{ savings }] = await myGoals(locals);
		expect(savings.map((entry) => entry.cents)).toEqual([-4_000, 10_000]);
		await removeSaving(locals, id, savings[0].id);
		expect((await myGoals(locals))[0].savings).toHaveLength(1);
		expect(JSON.stringify(await homeGoals(locals))).not.toMatch(/cents|pot|kept|savings/i);

		await deleteGoal(locals, id);
		expect(await myGoals(locals)).toEqual([]);
	});
});
