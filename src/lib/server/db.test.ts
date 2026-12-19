import { describe, expect, it, vi } from 'vitest';
import { friendlyMessage } from './db.js';

describe('friendlyMessage', () => {
	it('says when the database is behind the app', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(
			friendlyMessage({ code: 'PGRST204', message: "Could not find the 'place' column" })
		).toContain('npm run db:push');
		expect(
			friendlyMessage({ code: '42703', message: 'column plans.place does not exist' })
		).toContain('npm run db:push');
	});

	it('keeps table names off the screen otherwise', () => {
		expect(friendlyMessage({ code: '23505', message: 'duplicate key in plans' })).toBe(
			'Something went wrong on our side. Try again in a moment.'
		);
		expect(friendlyMessage({ code: 'P0001', message: 'Too many tries.' })).toBe('Too many tries.');
	});
});
