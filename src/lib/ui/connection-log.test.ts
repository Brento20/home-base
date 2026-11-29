import { describe, expect, it } from 'vitest';
import { parseServerTiming } from './connection-log.js';

describe('parseServerTiming', () => {
	it('reads the server’s own account of a request', () => {
		expect(
			parseServerTiming(
				'auth;dur=1.2, profile;dur=30.4, db;desc="3 calls";dur=40.5, total;dur=52.0'
			)
		).toEqual({ totalMs: 52, authMs: 1, dbMs: 41, calls: 3 });
	});

	it('copes with a missing or empty header', () => {
		expect(parseServerTiming('')).toEqual({ totalMs: null, authMs: null, dbMs: null, calls: null });
		expect(parseServerTiming('db;desc="1 call";dur=9.9, total;dur=12')).toEqual({
			totalMs: 12,
			authMs: null,
			dbMs: 10,
			calls: 1
		});
	});
});
