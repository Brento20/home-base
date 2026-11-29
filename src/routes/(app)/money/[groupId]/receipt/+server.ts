import { error } from '@sveltejs/kit';
import { getGroup } from '#lib/features/expenses/expenses.server.js';
import { downloadReceipt, isReceiptPath } from '#lib/features/expenses/receipt-files.server.js';
import type { RequestHandler } from './$types';

/**
 * A receipt, ?path=<group id>/<file>: kept, or scanned and waiting for its expense. Only for the
 * group's members (getGroup 404s otherwise, and storage checks again).
 */
export const GET: RequestHandler = async ({ locals, params, url }) => {
	const group = await getGroup(locals, params.groupId);
	const path = url.searchParams.get('path') ?? '';
	if (!isReceiptPath(group.id, path)) error(404, 'No such receipt');
	const file = await downloadReceipt(locals, path);
	if (!file) error(404, 'That receipt has gone');
	return new Response(file.bytes as BodyInit, {
		headers: {
			'content-type': file.type,
			'cache-control': 'private, max-age=3600',
			// PDFs open in the browser's viewer rather than downloading.
			'content-disposition': 'inline',
			'x-content-type-options': 'nosniff',
			// A file someone uploaded: shown, never able to run anything as this site.
			'content-security-policy':
				"sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"
		}
	});
};
