import { expect, it } from 'vitest';
import { keptNote } from './calendar-note.js';

const NOW = Date.parse('2026-12-26T06:00:00Z');

it('shows a kept change for a week, then lets it go', () => {
	expect(keptNote('edit', '2026-12-26T05:00:00Z', NOW)).toBe('edit');
	expect(keptNote('delete', '2026-12-19T06:00:01Z', NOW)).toBe('delete');
	expect(keptNote('edit', '2026-12-19T06:00:00Z', NOW)).toBeNull();
});

it('says nothing about a plan with nothing kept', () => {
	expect(keptNote(null, null, NOW)).toBeNull();
	expect(keptNote(undefined, undefined, NOW)).toBeNull();
	expect(keptNote('edit', null, NOW)).toBeNull();
	expect(keptNote('something else', '2026-12-26T05:00:00Z', NOW)).toBeNull();
});
