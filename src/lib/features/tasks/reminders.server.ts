import { sendPushes, type PushRow } from '#lib/features/notifications/notifications.server.js';
import { adminClient, adminReady } from '#lib/server/admin.server.js';

/**
 * Reminders at a set time ("bins tonight"), sent by the schedule (src/routes/task-reminders).
 *
 * The database does the deciding (claim_due_reminders, 20261231000600_task_reminders.sql): which
 * are due in each home's own time zone, who hears, and marking them sent as it hands them over,
 * so a reminder goes out at most once. A push that then fails isn't tried again; the reminder is
 * still in the person's notifications. It uses the secret key because nobody is signed in.
 */
export async function sendDueReminders(send: typeof fetch = fetch): Promise<{ pushes: number }> {
	if (!adminReady()) return { pushes: 0 };
	const db = adminClient();
	const { data, error } = await db.rpc('claim_due_reminders');
	if (error) throw new Error(`[reminders] ${error.message}`);
	const rows = (data ?? []) as PushRow[];
	await sendPushes(db, rows, send);
	return { pushes: rows.length };
}
