import { fail } from '@sveltejs/kit';
import { alertFrom } from '#lib/features/calendar/alerts.js';
import {
	calendarSyncReady,
	chooseCalendars,
	connectAccount,
	disconnectAccount,
	listMyCalendars,
	refreshCalendars,
	sendPlanChanges,
	setDefaultAlert,
	setDinners,
	setHomeBase,
	syncDue,
	syncMine
} from '#lib/features/calendar/calendar.server.js';
import { myId } from '#lib/features/household/household.server.js';
import { background } from '#lib/server/background.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * Preferences › Calendars: connect an Apple Account, choose which calendars come in and which of
 * those only you see, and pick the home base calendar, where the home's plans go, its default alert
 * and the dinners calendar. Personal and rarely opened, so it loads from the server each time rather than from the
 * phone's copy of the app's data.
 */
export const load: PageServerLoad = async ({ locals }) => ({
	...(await listMyCalendars(locals)),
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

	homeBase: async ({ request, locals }) => {
		const chosen = text(await request.formData(), 'calendar');
		const { message } = await setHomeBase(locals, chosen || null);
		if (message) return fail(400, { homeBase: { message } });
		// The home's plans start going there now, a few at a time; the job carries on with the rest.
		const sending = sendPlanChanges(locals);
		if (sending) background('calendar push', sending);
		return { homeBaseSaved: true };
	},

	alert: async ({ request, locals }) => {
		const minutes = alertFrom(text(await request.formData(), 'alert'));
		if (minutes === undefined)
			return fail(400, { alert: { message: 'Pick one of the alerts listed.' } });
		const { message } = await setDefaultAlert(locals, minutes);
		if (message) return fail(400, { alert: { message } });
		return { alertSaved: true };
	},

	dinners: async ({ request, locals }) => {
		const { message } = await setDinners(locals, text(await request.formData(), 'dinners') || null);
		if (message) return fail(400, { dinners: { message } });
		const sending = sendPlanChanges(locals);
		if (sending) background('calendar push', sending);
		return { dinnersSaved: true };
	},

	// Sync now: the account's calendar list afresh (a calendar made since shows up), your changes
	// out and your calendars in.
	sync: async ({ url, locals }) => {
		const message = await refreshCalendars(locals, url.searchParams.get('account') ?? '');
		if (message) return fail(400, { sync: { message } });
		return { synced: await syncMine(locals) };
	},

	disconnect: async ({ url, locals }) => {
		await disconnectAccount(locals, url.searchParams.get('account') ?? '');
		return { disconnected: true };
	}
};
