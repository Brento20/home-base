import { describe, expect, it } from 'vitest';
import { sampleExpenses, sampleReceiptFiles } from '#lib/server/sample-data.js';
import {
	applyReceipt,
	downloadReceipt,
	isReceiptPath,
	keepPendingReceipt,
	receiptFromForm
} from './receipt-files.server.js';

const GROUP = '3f0c1a52-8d4e-4b1a-9c3e-2a7b6d5e4f10';
const FILE = '0d9b8c7a-6e5f-4a3b-8c2d-1e0f9a8b7c6d';
// Sample mode: no Supabase, files kept in memory.
const locals = { supabase: null } as unknown as App.Locals;
const photo = (type = 'image/jpeg', size = 10) =>
	new File([new Uint8Array(size)], 'receipt.jpg', { type });

describe('receipt files', () => {
	it('only takes paths in the group’s own folder', () => {
		expect(isReceiptPath(GROUP, `${GROUP}/${FILE}.jpg`)).toBe(true);
		expect(isReceiptPath(GROUP, `${GROUP}/pending/${FILE}.pdf`)).toBe(true);
		expect(isReceiptPath(GROUP, `${GROUP}/pending/${FILE}.pdf`, { pending: false })).toBe(false);
		expect(isReceiptPath(GROUP, `${FILE}/${FILE}.jpg`)).toBe(false);
		expect(isReceiptPath(GROUP, `${GROUP}/../${FILE}.jpg`)).toBe(false);
		expect(isReceiptPath(GROUP, `${GROUP}/${FILE}.exe`)).toBe(false);
	});

	it('reads the form: a new file wins, then the path it carries', () => {
		const form = new FormData();
		form.set('receipt', `${GROUP}/${FILE}.jpg`);
		expect(receiptFromForm(form, GROUP).plan).toEqual({
			kind: 'path',
			path: `${GROUP}/${FILE}.jpg`
		});
		form.set('receipt_file', photo());
		expect(receiptFromForm(form, GROUP).plan.kind).toBe('file');
		form.set('receipt_file', photo('text/html'));
		expect(receiptFromForm(form, GROUP).problem).toMatch(/photo or a PDF/);
		const other = new FormData();
		other.set('receipt', `someone-else/${FILE}.jpg`);
		expect(receiptFromForm(other, GROUP).problem).toBeTruthy();
		expect(receiptFromForm(new FormData(), GROUP).plan).toEqual({ kind: 'none' });
	});

	it('a scanned receipt waits, then moves into place when its expense saves', async () => {
		const expense = { ...sampleExpenses[0], id: 'receipt-test', groupId: GROUP, receiptPath: null };
		sampleExpenses.push(expense);

		const pending = await keepPendingReceipt(locals, GROUP, photo());
		expect(pending).toMatch(new RegExp(`^${GROUP}/pending/.+\\.jpg$`));
		expect(await downloadReceipt(locals, pending!)).not.toBeNull();

		await applyReceipt(locals, GROUP, expense.id, { kind: 'path', path: pending! }, null);
		expect(expense.receiptPath).toMatch(new RegExp(`^${GROUP}/[^/]+\\.jpg$`));
		expect(sampleReceiptFiles.has(pending!)).toBe(false);
		const kept = expense.receiptPath!;

		// Replaced with a PDF: the old file goes.
		await applyReceipt(
			locals,
			GROUP,
			expense.id,
			{ kind: 'file', file: photo('application/pdf') },
			kept
		);
		expect(expense.receiptPath).toMatch(/\.pdf$/);
		expect(sampleReceiptFiles.has(kept)).toBe(false);

		// Removed.
		const pdf = expense.receiptPath!;
		await applyReceipt(locals, GROUP, expense.id, { kind: 'none' }, pdf);
		expect(expense.receiptPath).toBeNull();
		expect(sampleReceiptFiles.has(pdf)).toBe(false);
	});

	it('won’t keep something that isn’t a receipt', async () => {
		expect(await keepPendingReceipt(locals, GROUP, photo('image/gif'))).toBeNull();
		expect(
			await keepPendingReceipt(locals, GROUP, photo('image/jpeg', 6 * 1024 * 1024))
		).toBeNull();
		expect(await keepPendingReceipt(locals, GROUP, null)).toBeNull();
	});
});
