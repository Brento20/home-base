/**
 * The Apple Health Shortcut, written as a prompt for the Shortcuts app's own AI ("describe a
 * shortcut"), with the person's address and key filled in, so setting it up is copy, paste,
 * done. The same recipe as the manual steps on Preferences › Apple Health. Ranges are a day at
 * least: a few hours caught nothing when the Watch had been off.
 */

/** Heart rate readings sent at most (a day, newest first): keeps the post well inside the limit. */
export const HEART_LIMIT = 2500;

export function shortcutPrompt(address: string, header: string) {
	return `Make a shortcut called “Send Health to home base”. Don’t add Quick Look, Show Result, alerts or notifications.

1. Find Health Samples where Type is Heart Rate and Start Date is in the last 1 day. Sort by Start Date, latest first. Limit ${HEART_LIMIT}.
2. Repeat with each item: Text made of the item’s Start Date (Date Format ISO 8601, with Include ISO 8601 Time on), then “ | ”, then the item’s Value. After End Repeat, Combine Text from the Repeat Results with New Lines.
3. Find Health Samples where Type is Active Energy and Start Date is in the last 1 day, Group by Hour. Repeat with each item: Text of its Start Date (ISO 8601, with time), “ | ”, its Value, “ | ”, its Unit. Combine Text from the Repeat Results with New Lines.
4. Find Health Samples where Type is Resting Heart Rate and Start Date is in the last 7 days. Repeat with each item: Text of its Start Date (ISO 8601, with time), “ | ”, its Value. Combine Text from the Repeat Results with New Lines.
5. Get Contents of URL ${address} with Method POST, a header Authorization set to ${header}, and Request Body JSON with three Text fields: heart_rate set to the Combined Text from step 2, active_energy set to the Combined Text from step 3, and resting_heart_rate set to the Combined Text from step 4.`;
}
