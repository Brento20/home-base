import { fail } from '@sveltejs/kit';
import {
	calendarSyncReady,
	chooseCalendars,
	connectAccount,
	disconnectAccount,
	listMyCalendars,
	syncDue,
	syncMine
} from '#lib/features/calendar/calendar.server.js';
import { myId } from '#lib/features/household/household.server.js';
import { background } from '#lib/server/background.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * Preferences › Calendars: connect an Apple Account, choose which calendars come in, and which of
 * those only you see. Personal and rarely opened, so it loads from the server each time rather
 * than from the phone's copy of the app's data.
 */
export const load: PageServerLoad = async ({ locals }) => ({
	accounts: await listMyCalendars(locals),
	ready: !locals.sampleMode && calendarSyncReady(),
	sampleMode: locals.sampleMode
});

const text = (form: FormData, name: string) => String(form.get(name) ?? '');

export const actions: Actions = {
	connect: async ({ request, locals }) => {
		const form = await request.formData();
		const appleId = text(form, 'appleId');
		const result = await connectAccount(locals, appleId, text(form, 'password'));
		if (result.message)
			return fail(400, {
				connect: { appleId, message: result.message, field: result.field ?? null }
			});
		return { connected: result.accountId };
	},

	choose: async ({ request, locals }) => {
		const form = await request.formData();
		const accountId = text(form, 'account');
		const ids = form.getAll('calendar').map(String);
		await chooseCalendars(
			locals,
			accountId,
			ids.map((id) => ({
				id,
				chosen: form.get(`chosen-${id}`) === 'on',
				private: form.get(`private-${id}`) === 'on'
			}))
		);
		// Start bringing the new ones in now, rather than at the next scheduled run.
		if (locals.supabase)
			background(
				'calendar sync',
				syncDue({ profileId: myId(locals), limit: 1, budget: 4, force: true })
			);
		return { chosen: accountId };
	},

	check: async ({ locals }) => {
		const summary = await syncMine(locals);
		return { checked: summary };
	},

	disconnect: async ({ url, locals }) => {
		await disconnectAccount(locals, url.searchParams.get('account') ?? '');
		return { disconnected: true };
	}
};
