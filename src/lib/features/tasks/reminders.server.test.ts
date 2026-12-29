import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '#lib/types.js';

/** Reminders: what the form accepts, and what the schedule sends. */

const env = vi.hoisted(() => ({
	SUPABASE_URL: '',
	SUPABASE_SECRET_KEY: '',
	VAPID_PUBLIC_KEY: '',
	VAPID_PRIVATE_KEY: '',
	VAPID_SUBJECT: ''
}));
vi.mock('$app/env/private', () => env);

const rpc = vi.hoisted(() => vi.fn());
vi.mock('#lib/server/admin.server.js', () => ({
	adminReady: () => Boolean(env.SUPABASE_SECRET_KEY),
	adminClient: () => ({ rpc })
}));

const { sendDueReminders } = await import('./reminders.server.js');
const { parseTaskForm } = await import('./tasks.server.js');

describe('a reminder on the task form', () => {
	// 5 pm on Thursday 3 December in Sydney, the default home.
	const now = new Date('2026-12-03T06:00:00Z');
	const people: Profile[] = [];
	const read = (
		fields: Record<string, string>,
		saved?: { dueOn: string | null; remindAt?: string | null }
	) => {
		const form = new FormData();
		for (const [name, value] of Object.entries({ title: 'Bins', ...fields })) form.set(name, value);
		return parseTaskForm(form, people, { now, saved });
	};

	it('is off when no time is given', () => {
		expect(read({ due: 'today' }).input.remindAt).toBeNull();
	});

	it('takes a time later today, and today when no day is picked', () => {
		const { input, valid } = read({ due: 'none', remindAt: '18:00' });
		expect(valid).toBe(true);
		expect(input).toMatchObject({ dueOn: '2026-12-03', remindAt: '18:00' });
	});

	it('turns back a time that’s gone in the home’s zone, or isn’t one', () => {
		expect(read({ due: 'today', remindAt: '16:55' }).errors.remindAt).toMatch(/already gone/);
		expect(read({ due: 'tomorrow', remindAt: '16:55' }).valid).toBe(true);
		expect(read({ due: 'today', remindAt: '25:00' }).errors.remindAt).toMatch(/look right/);
	});

	it('still lets a task be edited after its reminder went out', () => {
		const fields = { due: 'date', dueDate: '2026-12-03', remindAt: '16:00' };
		expect(read(fields, { dueOn: '2026-12-03', remindAt: '16:00' }).valid).toBe(true);
		expect(read(fields, { dueOn: '2026-12-03', remindAt: '15:00' }).valid).toBe(false);
	});
});

describe('sendDueReminders', () => {
	beforeEach(async () => {
		rpc.mockReset();
		env.SUPABASE_SECRET_KEY = 'secret';
		const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
			'sign',
			'verify'
		])) as CryptoKeyPair;
		const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
		const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
		env.VAPID_PUBLIC_KEY = btoa(String.fromCharCode(...raw))
			.replace(/\+/g, '-')
			.replace(/\//g, '_')
			.replace(/=+$/, '');
		env.VAPID_PRIVATE_KEY = jwk.d!;
	});

	const row = (endpoint: string) => ({
		notification_id: 'n-1',
		kind: 'task_reminder',
		actor_name: 'home base',
		subject: 'Put the bins out',
		detail: '',
		place: '',
		amount_cents: null,
		currency: null,
		starts_at: '2026-12-03T00:00:00Z',
		unread: 1,
		endpoint,
		// A real phone key (RFC 8291's example), so the message can actually be sealed.
		p256dh:
			'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
		auth: 'BTBZMqHH6r4Tts7J_aSIgg',
		time_zone: 'Australia/Sydney'
	});

	it('does nothing without the secret key', async () => {
		env.SUPABASE_SECRET_KEY = '';
		expect(await sendDueReminders()).toEqual({ pushes: 0 });
		expect(rpc).not.toHaveBeenCalled();
	});

	it('sends what the database hands over, and forgets a phone that’s gone', async () => {
		rpc.mockImplementation(async (name: string) =>
			name === 'claim_due_reminders'
				? {
						data: [
							row('https://web.push.apple.com/live'),
							row('https://fcm.googleapis.com/fcm/send/gone')
						],
						error: null
					}
				: { data: [], error: null }
		);
		const send = vi.fn(
			async (url: string) => new Response(null, { status: url.includes('gone') ? 410 : 201 })
		);
		expect(await sendDueReminders(send as unknown as typeof fetch)).toEqual({ pushes: 2 });
		expect(send).toHaveBeenCalledTimes(2);
		expect(rpc).toHaveBeenCalledWith('drop_push_subscription', {
			endpoint: 'https://fcm.googleapis.com/fcm/send/gone'
		});
	});

	it('sends goal reminders along with them, and still sends tasks if goals can’t be read', async () => {
		const send = vi.fn(async () => new Response(null, { status: 201 }));
		rpc.mockImplementation(async (name: string) =>
			name === 'claim_goal_reminders'
				? {
						data: [
							{ ...row('https://web.push.apple.com/goal'), kind: 'goal_reminder', detail: '1:3' }
						],
						error: null
					}
				: { data: [row('https://web.push.apple.com/task')], error: null }
		);
		expect(await sendDueReminders(send as unknown as typeof fetch)).toEqual({ pushes: 2 });

		send.mockClear();
		rpc.mockImplementation(async (name: string) =>
			name === 'claim_goal_reminders'
				? { data: null, error: { message: 'no goals' } }
				: { data: [row('https://web.push.apple.com/task')], error: null }
		);
		await expect(sendDueReminders(send as unknown as typeof fetch)).rejects.toThrow('no goals');
		expect(send).toHaveBeenCalledTimes(1);
	});

	it('fails loudly when the database does, so the log shows it', async () => {
		rpc.mockResolvedValue({ data: null, error: { message: 'no such function' } });
		await expect(sendDueReminders()).rejects.toThrow('no such function');
	});
});
