import { expect, test } from 'vitest';
import type { Profile } from '#lib/types.js';
import { expensePeople, groupPeople } from './group-people.js';

const person = (id: string): Profile => ({
	id,
	displayName: id,
	initials: id[0],
	accentColour: '#d6dce2',
	avatarUrl: null
});
const people = groupPeople(['ann', 'gone', 'bob'], [person('bob'), person('ann')]);

test('someone who no longer lives here is a former housemate, in their place', () => {
	expect(people.map((entry) => entry.displayName)).toEqual(['ann', 'Former housemate', 'bob']);
});

test('a new expense leaves them out; one they were on keeps them', () => {
	const ids = (paidBy: string, included: string[]) =>
		expensePeople(people, { paidBy, included }).map((entry) => entry.id);
	expect(ids('ann', ['ann', 'bob'])).toEqual(['ann', 'bob']);
	expect(ids('gone', ['ann'])).toEqual(['ann', 'gone', 'bob']);
	expect(ids('ann', ['ann', 'gone'])).toEqual(['ann', 'gone', 'bob']);
});
