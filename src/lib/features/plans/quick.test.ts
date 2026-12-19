import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ ANTHROPIC_API_KEY: '', ANTHROPIC_BASE_URL: '' }));
const { fromAnswer } = await import('./quick.server.js');

const part = (title: string, date: string, startTime = '19:00') => ({
	title,
	date,
	allDay: false,
	startTime,
	endTime: '',
	location: 'Centennial Park',
	notes: ''
});

const answer = {
	isPlan: true,
	plans: [
		part('Laneway day one', '2027-02-06', '12:00'),
		part('Laneway day two', '2027-02-07', 'noon')
	],
	lookUp: 'Centennial Park, Sydney',
	replyBy: '2026-12-30',
	inviteNotes: ['Bring ID', ' Bring ID ', 'Cash only'],
	bring: ['Sunscreen'],
	isTicket: true
};

describe('fromAnswer', () => {
	it('makes the first plan the form’s and offers the rest', () => {
		const read = fromAnswer(answer, '2026-12-19');
		expect(read?.values).toMatchObject({ title: 'Laneway day one', startTime: '12:00', place: '' });
		expect(read?.more).toHaveLength(1);
		// A time it can't read becomes the form's usual 7pm.
		expect(read?.more[0]).toMatchObject({ title: 'Laneway day two', startTime: '19:00' });
		expect(read?.lookup).toBe('Centennial Park, Sydney');
	});

	it('keeps the extras tidy', () => {
		expect(fromAnswer(answer, '2026-12-19')?.extras).toEqual({
			replyBy: '2026-12-30',
			notes: ['Bring ID', 'Cash only'],
			bring: ['Sunscreen'],
			isTicket: true
		});
	});

	it('drops a reply-by day that’s been and gone', () => {
		expect(fromAnswer(answer, '2027-01-02')?.extras.replyBy).toBe('');
	});

	it('is null when it isn’t a plan', () => {
		expect(fromAnswer({ ...answer, isPlan: false }, '2026-12-19')).toBeNull();
		expect(fromAnswer({ ...answer, plans: [part('  ', '2027-02-06')] }, '2026-12-19')).toBeNull();
		expect(fromAnswer(null, '2026-12-19')).toBeNull();
	});
});
