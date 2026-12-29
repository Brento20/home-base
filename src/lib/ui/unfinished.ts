/**
 * A form someone left halfway, kept in memory so it's there when they come back: a slip of the back
 * gesture or a look at another tab shouldn't cost them what they'd typed. Never on the server
 * (memory there is shared by everyone), never written to the phone, and gone once it's saved, the
 * app closes or they sign out.
 */
import { browser } from '$app/env';

const left = new Map<string, unknown>();

export const keepUnfinished = (key: string, value: unknown) => {
	if (browser) left.set(key, value);
};

/** What was left, once: the form has it again now. */
export function takeUnfinished<T>(key: string): T | null {
	const value = left.get(key);
	left.delete(key);
	return (value as T) ?? null;
}

export const forgetUnfinished = () => left.clear();
