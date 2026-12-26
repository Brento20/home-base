import { expect, test } from 'vitest';
import { deletionWords } from './delete-account.js';

const shared = { homeName: 'The Terrace', alone: false, handsOver: false, unsettled: false };

test('with housemates, what runs the home stays', () => {
	const words = deletionWords(shared);
	expect(words.stays.join(' ')).toContain('Former housemate');
	expect(words.goes.join(' ')).not.toContain('The Terrace');
	expect(words.warning).toBeNull();
});

test('the last person home takes the home with them', () => {
	const words = deletionWords({ ...shared, alone: true, unsettled: true });
	expect(words.goes.at(-1)).toContain('The Terrace and everything in it');
	expect(words.stays).toEqual([]);
	expect(words.warning).toBeNull();
});

test('says when someone else becomes the owner, and when money is unsettled', () => {
	const words = deletionWords({ ...shared, handsOver: true, unsettled: true });
	expect(words.stays.at(-1)).toContain('becomes the owner');
	expect(words.warning).toContain('Settle up first');
});

test('with no home yet, there is nothing to leave behind', () => {
	const words = deletionWords({ ...shared, homeName: null });
	expect(words.stays).toEqual([]);
	expect(words.goes).toHaveLength(3);
});
