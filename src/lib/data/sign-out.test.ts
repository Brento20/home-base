import { describe, expect, it } from 'vitest';
import { followSignOut } from './sign-out.js';

const site = 'https://home.example';

describe('a data request sent to the welcome page (signed out)', () => {
	it('takes you there from inside the app', () => {
		expect(followSignOut(`${site}/welcome`, `${site}/money`)).toBe(true);
		expect(followSignOut(`${site}/welcome`, `${site}/plans/12?view=week`)).toBe(true);
	});

	it('stays put on the welcome page, sign in, sign up or a forgotten password (no reload loop)', () => {
		for (const page of ['/welcome', '/login', '/signup', '/forgot', '/login?link=expired']) {
			expect(followSignOut(`${site}/welcome`, `${site}${page}`)).toBe(false);
		}
	});
});
