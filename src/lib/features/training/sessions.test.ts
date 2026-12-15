import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ NOTES_KEY: '' }));
vi.mock('#lib/features/household/household.server.js', () => ({
	myId: () => 'me',
	getHouseholdId: async () => 'home'
}));
vi.mock('#lib/server/ai.js', () => ({ aiConfigured: false, askForJson: async () => null }));

const { SAMPLE_EXERCISES, sampleHevy } = await import('#lib/features/hevy/hevy.server.js');
const { sampleTasks } = await import('#lib/server/sample-data.js');
const { addDays, todayISO } = await import('#lib/time.js');
const training = await import('./training.server.js');
const { sessionDates } = await import('./sessions.server.js');

import type { TrainingProfile } from './program.js';

describe('sessions on the task list', () => {
	it('finds a session’s days within the block and the range', () => {
		// A block from Wednesday 16 Dec, 3 weeks: Mondays are 21 and 28 Dec, 4 Jan.
		expect(sessionDates('2026-12-16', 3, 1, '2026-12-16', '2027-01-31')).toEqual([
			'2026-12-21',
			'2026-12-28',
			'2027-01-04'
		]);
		expect(sessionDates('2026-12-16', 3, 3, '2026-12-17', '2026-12-23')).toEqual(['2026-12-23']);
	});

	it('puts this week’s sessions on the list, ticks one off when Hevy logs it, and clears the rest at the end', async () => {
		const locals = {
			supabase: null,
			home: { timeZone: 'Australia/Sydney' }
		} as unknown as App.Locals;
		const today = todayISO();
		const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
		sampleHevy.link = {
			name: 'sample',
			exercises: SAMPLE_EXERCISES,
			exercisesAt: new Date().toISOString()
		};
		training.sampleTraining.profile = {
			goal: 'muscle',
			weekdays: [weekday, (weekday + 3) % 7],
			minutes: 60,
			kit: 'gym',
			experience: 'regular',
			avoid: '',
			heightCm: null,
			useBody: true
		} satisfies TrainingProfile;
		training.sampleTraining.blocks = [];

		await training.planBlock(locals);
		await training.startBlock(locals);
		const { active } = await training.myBlocks(locals);
		const mine = () =>
			sampleTasks.filter((task) => task.workout?.session?.startsWith(`${active!.id}:`));
		// This week only: two sessions, today's and the one three days on.
		expect(
			mine()
				.map((task) => task.dueOn)
				.sort()
		).toEqual([today, addDays(today, 3)]);
		// Syncing again adds nothing twice.
		await training.syncWorkouts(locals);
		expect(mine()).toHaveLength(2);

		const session = active!.plan.sessions.find((entry) => entry.weekday === weekday)!;
		training.logSampleWorkout({
			id: crypto.randomUUID(),
			routineId: session.routineId,
			title: session.title,
			startedAt: new Date().toISOString(),
			endedAt: null,
			exercises: []
		});
		const { ticked } = await training.syncWorkouts(locals);
		expect(ticked).toBe(1);
		expect(mine().find((task) => task.dueOn === today)?.completedAt).toBeTruthy();

		await training.endBlock(locals);
		expect(mine().filter((task) => !task.completedAt)).toHaveLength(0);
		expect(mine()).toHaveLength(1);
	});
});
