import { sendPushes, type PushRow } from '#lib/features/notifications/notifications.server.js';
import { adminClient, adminReady } from '#lib/server/admin.server.js';

/**
 * Reminders at a set time ("bins tonight"), sent by the schedule (src/routes/task-reminders), and
 * the ones for people's goals (claim_goal_reminders, 20261231001200_goals.sql), which work the same.
 *
 * The database does the deciding (claim_due_reminders, 20261231000700_task_reminders.sql): which
 * are due in each home's own time zone, who hears, and marking them sent as it hands them over,
 * so a reminder goes out at most once. A push that then fails isn't tried again; the reminder is
 * still in the person's notifications. It uses the secret key because nobody is signed in.
 */
export async function sendDueReminders(send: typeof fetch = fetch): Promise<{ pushes: number }> {
	if (!adminReady()) return { pushes: 0 };
	const db = adminClient();
	const [tasks, goals] = await Promise.all([
		db.rpc('claim_due_reminders'),
		db.rpc('claim_goal_reminders')
	]);
	// Each was marked sent as it was handed over, so one failing mustn't lose the other's.
	const rows = [...(tasks.data ?? []), ...(goals.data ?? [])] as PushRow[];
	await sendPushes(db, rows, send);
	const problem = tasks.error ?? goals.error;
	if (problem) throw new Error(`[reminders] ${problem.message}`);
	return { pushes: rows.length };
}
