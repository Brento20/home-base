/**
 * Who's in a money group, for showing. Someone who has left the home, or deleted their account,
 * is still in its history and its balances, so they're kept as "Former housemate": you can
 * settle up with them, but a new expense doesn't start with them in it.
 */
import type { Profile } from '#lib/types.js';

const formerHousemate = (id: string): Profile => ({
	id,
	displayName: 'Former housemate',
	initials: 'F',
	accentColour: '#d6dce2',
	avatarUrl: null,
	former: true
});

/** The group's people in the order they joined, given everyone who lives here now. */
export const groupPeople = (memberIds: readonly string[], housemates: readonly Profile[]) =>
	memberIds.map((id) => housemates.find((person) => person.id === id) ?? formerHousemate(id));

/** The people an expense can be between: who's here now, and anyone already on it. */
export const expensePeople = (
	people: readonly Profile[],
	values: { paidBy: string; included: readonly string[] }
) =>
	people.filter(
		(person) => !person.former || person.id === values.paidBy || values.included.includes(person.id)
	);
