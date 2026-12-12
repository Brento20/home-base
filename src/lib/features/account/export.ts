/**
 * What Download my data leaves out. The file is meant to be safe to keep in a downloads folder,
 * email to yourself or hand to someone helping you, so anything that works as a key, or that the
 * app keeps to unlock or reach something, stays out:
 *
 * - secret notes: the title and that it's secret, never the body (open it in the app instead);
 * - phones: the push address and its keys (anyone holding them could send that phone pushes);
 *   which kinds, quiet hours and time zone stay;
 * - house-sitter links: the token's hash;
 * - plans: the event's address in iCloud, which carries the Apple account's number.
 *
 * A new column that unlocks or reaches something goes in KEEP_OUT.
 */
export const KEEP_OUT: Readonly<Record<string, readonly string[]>> = {
	push_subscriptions: ['endpoint', 'p256dh', 'auth'],
	sitter_links: ['token_hash'],
	plans: ['calendar_href']
};

/** Rows from `table` without the columns KEEP_OUT names for it. */
export function withoutKeptOut(table: string, rows: readonly unknown[]): unknown[] {
	const hidden = KEEP_OUT[table];
	if (!hidden) return [...rows];
	return rows.map((row) =>
		row && typeof row === 'object'
			? Object.fromEntries(Object.entries(row).filter(([column]) => !hidden.includes(column)))
			: row
	);
}

type Note = { title: string; body: string; isSecret: boolean; updatedAt: string; locked?: boolean };

/** A note as the file shows it: secret (and locked) notes keep their title, not their body. */
export function exportNote({ title, body, isSecret, updatedAt, locked }: Note) {
	return { title, body: isSecret || locked ? null : body, secret: isSecret, updatedAt };
}
