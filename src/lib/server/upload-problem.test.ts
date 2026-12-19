import { describe, expect, it } from 'vitest';
import { uploadProblem } from './photo-files.js';

describe('uploadProblem', () => {
	const fallback = 'That photo didn’t upload. Try again.';
	it('says what Storage meant', () => {
		expect(
			uploadProblem({ message: 'new row violates row-level security policy' }, fallback)
		).toContain('permissions');
		expect(uploadProblem({ message: 'Bucket not found' }, fallback)).toContain('npm run db:push');
		expect(
			uploadProblem({ message: 'The database schema is invalid or incompatible.' }, fallback)
		).toContain('database rule');
		expect(
			uploadProblem({ message: 'The object exceeded the maximum allowed size' }, fallback)
		).toBe('That photo is too big.');
		expect(uploadProblem({ message: 'mime type image/heic is not supported' }, fallback)).toBe(
			'That photo type isn’t supported.'
		);
	});

	it('falls back to try again', () => {
		expect(uploadProblem({ message: 'fetch failed' }, fallback)).toBe(fallback);
		expect(uploadProblem(null, fallback)).toBe(fallback);
	});
});
