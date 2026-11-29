import { error } from '@sveltejs/kit';
import { background } from '#lib/server/background.js';
import { sampleExpenses, sampleReceiptFiles } from '#lib/server/sample-data.js';

/**
 * Receipts kept with their expense, in the private `receipts` bucket
 * (20261203000000_money_personal_receipts.sql): `<group id>/<file>`, readable by the group's
 * members. A scanned receipt is kept the moment it's scanned, under `<group id>/pending/`, so the
 * form can carry its path; saving the expense moves it into place. Pending ones left behind (the
 * expense never saved) are cleared after a day.
 */

const BUCKET = 'receipts';
/** What a phone sends after shrinking (photo.ts), or an invoice as a PDF. */
const TYPES: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
	'application/pdf': 'pdf'
};
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PENDING_DAY_MS = 24 * 60 * 60 * 1000;

/** A path inside this group's folder: kept (`<group>/<file>`) or waiting (`<group>/pending/<file>`). */
export function isReceiptPath(groupId: string, path: string, { pending = true } = {}) {
	if (groupId.startsWith('sample-')) return path.startsWith(`${groupId}/`);
	const kept = new RegExp(`^${groupId}/${UUID}\\.(jpg|png|webp|pdf)$`);
	const waiting = new RegExp(`^${groupId}/pending/${UUID}\\.(jpg|png|webp|pdf)$`);
	return kept.test(path) || (pending && waiting.test(path));
}

export const isPendingReceipt = (path: string) => path.includes('/pending/');
export const isPdfReceipt = (path: string) => path.endsWith('.pdf');

/** Why a file can't be a receipt, or null. */
export function receiptProblem(file: File): string | null {
	if (!TYPES[file.type]) return 'A receipt has to be a photo or a PDF.';
	if (file.size > RECEIPT_MAX_BYTES) return 'That receipt is over 5 MB. Try a smaller photo.';
	return null;
}

async function upload(locals: App.Locals, path: string, file: File) {
	if (!locals.supabase) {
		sampleReceiptFiles.set(path, {
			bytes: new Uint8Array(await file.arrayBuffer()),
			type: file.type
		});
		return true;
	}
	const { error: problem } = await locals.supabase.storage
		.from(BUCKET)
		.upload(path, file, { contentType: file.type, upsert: false });
	if (problem) console.error('[receipts] upload', problem);
	return !problem;
}

async function remove(locals: App.Locals, paths: string[]) {
	if (paths.length === 0) return;
	if (!locals.supabase) {
		for (const path of paths) sampleReceiptFiles.delete(path);
		return;
	}
	const { error: problem } = await locals.supabase.storage.from(BUCKET).remove(paths);
	if (problem) console.error('[receipts] remove', problem);
}

/** Keeps a just-scanned receipt until its expense is saved. Its path, or null if it didn't upload. */
export async function keepPendingReceipt(
	locals: App.Locals,
	groupId: string,
	photo: FormDataEntryValue | null
): Promise<string | null> {
	if (!(photo instanceof File) || photo.size === 0 || receiptProblem(photo)) return null;
	const path = `${groupId}/pending/${crypto.randomUUID()}.${TYPES[photo.type]}`;
	if (!(await upload(locals, path, photo))) return null;
	background('receipts', clearStalePending(locals, groupId));
	return path;
}

/** Pending receipts over a day old: scanned, then the expense was never saved. */
async function clearStalePending(locals: App.Locals, groupId: string) {
	if (!locals.supabase) return;
	const { data } = await locals.supabase.storage.from(BUCKET).list(`${groupId}/pending`, {
		limit: 100
	});
	const stale = (data ?? [])
		.filter((file) => file.created_at && Date.now() - Date.parse(file.created_at) > PENDING_DAY_MS)
		.map((file) => `${groupId}/pending/${file.name}`);
	await remove(locals, stale);
}

/**
 * What the form says to do with the receipt: keep the one it had, use a scanned one or a new
 * file, or have none. `receipt` is the path the form carries ('' for none); `receipt_file` a file
 * chosen in the form, which wins.
 */
export type ReceiptPlan =
	{ kind: 'none' } | { kind: 'path'; path: string } | { kind: 'file'; file: File };

export function receiptFromForm(
	form: FormData,
	groupId: string
): { plan: ReceiptPlan; problem: string | null } {
	const file = form.get('receipt_file');
	if (file instanceof File && file.size > 0) {
		const problem = receiptProblem(file);
		return problem
			? { plan: { kind: 'none' }, problem }
			: { plan: { kind: 'file', file }, problem: null };
	}
	const path = String(form.get('receipt') ?? '').trim();
	if (!path) return { plan: { kind: 'none' }, problem: null };
	if (!isReceiptPath(groupId, path))
		return { plan: { kind: 'none' }, problem: 'That receipt didn’t come through. Add it again.' };
	return { plan: { kind: 'path', path }, problem: null };
}

/**
 * Makes an expense's receipt match the plan, after the expense itself has saved: uploads or moves
 * the new one into place, records it, and removes the one it replaced.
 */
export async function applyReceipt(
	locals: App.Locals,
	groupId: string,
	expenseId: string,
	plan: ReceiptPlan,
	before: string | null
) {
	let next: string | null = null;
	if (plan.kind === 'file') {
		const path = `${groupId}/${crypto.randomUUID()}.${TYPES[plan.file.type]}`;
		if (!(await upload(locals, path, plan.file)))
			error(500, 'The receipt didn’t upload. Try again.');
		next = path;
	} else if (plan.kind === 'path') {
		next = isPendingReceipt(plan.path) ? await settle(locals, groupId, plan.path) : plan.path;
	}
	if (next === before) return;

	if (!locals.supabase) {
		const expense = sampleExpenses.find((entry) => entry.id === expenseId);
		if (expense) expense.receiptPath = next;
	} else {
		const { error: problem } = await locals.supabase
			.from('expenses')
			.update({ receipt_path: next })
			.eq('id', expenseId)
			.eq('group_id', groupId);
		if (problem) {
			if (plan.kind === 'file' && next) await remove(locals, [next]);
			console.error('[receipts] record', problem);
			error(500, 'The receipt didn’t save. Try again.');
		}
	}
	if (before) await remove(locals, [before]);
}

/** A pending receipt moved beside the kept ones. */
async function settle(locals: App.Locals, groupId: string, pending: string) {
	const path = `${groupId}/${pending.split('/').pop()}`;
	if (!locals.supabase) {
		const file = sampleReceiptFiles.get(pending);
		if (file) {
			sampleReceiptFiles.set(path, file);
			sampleReceiptFiles.delete(pending);
		}
		return path;
	}
	const { error: problem } = await locals.supabase.storage.from(BUCKET).move(pending, path);
	if (problem) {
		console.error('[receipts] move', problem);
		error(500, 'The receipt didn’t save. Try scanning it again.');
	}
	return path;
}

/** Before an expense is deleted: its receipt (the row goes with the expense). */
export async function removeReceiptFile(locals: App.Locals, path: string | null | undefined) {
	if (path) await remove(locals, [path]);
}

/** The file itself, for the receipt route and the tax download: only for the group's members. */
export async function downloadReceipt(
	locals: App.Locals,
	path: string
): Promise<{ bytes: Uint8Array; type: string } | null> {
	if (!locals.supabase) return sampleReceiptFiles.get(path) ?? null;
	const { data } = await locals.supabase.storage.from(BUCKET).download(path);
	if (!data) return null;
	return { bytes: new Uint8Array(await data.arrayBuffer()), type: data.type || typeFor(path) };
}

function typeFor(path: string) {
	const extension = path.split('.').pop() ?? '';
	return Object.entries(TYPES).find(([, value]) => value === extension)?.[0] ?? 'image/jpeg';
}

/** The file extension a receipt is saved with ("jpg", "pdf"…). */
export const receiptExtension = (path: string) => path.split('.').pop() ?? 'jpg';
