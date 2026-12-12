import { describe, expect, it } from 'vitest';
import { exportNote, withoutKeptOut } from './export.js';

describe('Download my data', () => {
	it('leaves out a secret note’s body', () => {
		const note = { title: 'Wi-Fi', body: 'Password: hunter2', isSecret: true, updatedAt: 'x' };
		expect(exportNote(note)).toEqual({ title: 'Wi-Fi', body: null, secret: true, updatedAt: 'x' });
	});

	it('keeps an everyday note’s body', () => {
		const note = { title: 'Bins', body: 'Thursday', isSecret: false, updatedAt: 'x' };
		expect(exportNote(note).body).toBe('Thursday');
	});

	it('leaves out a locked note’s body', () => {
		const note = { title: 'Old', body: '', isSecret: false, updatedAt: 'x', locked: true };
		expect(exportNote(note).body).toBeNull();
	});

	it('leaves out push addresses and keys, keeping the settings', () => {
		const phone = {
			id: '1',
			endpoint: 'https://web.push.apple.com/a',
			p256dh: 'k',
			auth: 'a',
			groups: ['money'],
			quiet_from: 22
		};
		expect(withoutKeptOut('push_subscriptions', [phone])).toEqual([
			{ id: '1', groups: ['money'], quiet_from: 22 }
		]);
	});

	it('leaves out sitter token hashes and iCloud addresses', () => {
		expect(withoutKeptOut('sitter_links', [{ id: '1', token_hash: 'h', label: 'Ben' }])).toEqual([
			{ id: '1', label: 'Ben' }
		]);
		expect(
			withoutKeptOut('plans', [{ id: '1', title: 'Gym', calendar_href: '/123/calendars/x.ics' }])
		).toEqual([{ id: '1', title: 'Gym' }]);
	});

	it('passes other tables through untouched', () => {
		const rows = [{ id: '1', title: 'Clean the bathroom' }];
		expect(withoutKeptOut('tasks', rows)).toEqual(rows);
	});
});
