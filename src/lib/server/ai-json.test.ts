import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ ANTHROPIC_API_KEY: '', ANTHROPIC_BASE_URL: '' }));
const { jsonIn } = await import('./ai.js');

describe('jsonIn', () => {
	it('reads a fenced JSON answer', () => {
		expect(jsonIn('Found it.\n```json\n{"found": true, "name": "Fratelli"}\n```')).toEqual({
			found: true,
			name: 'Fratelli'
		});
	});

	it('reads the object after some words', () => {
		expect(jsonIn('Here it is: {"found": false}')).toEqual({ found: false });
	});

	it('is null when there isn’t one', () => {
		expect(jsonIn('I couldn’t find that place.')).toBeNull();
		expect(jsonIn('{ not json }')).toBeNull();
	});
});
