import { fail, redirect } from '@sveltejs/kit';
import { getHousehold } from '#lib/features/household/household.server.js';
import {
	HOME_NAME_MAX,
	HOME_NAME_MIN,
	leaveHome,
	renameHome,
	setHomePlace
} from '#lib/features/homes/homes.server.js';
import { inviteLink } from '#lib/features/homes/invites.js';
import { createInvite, listInvites, revokeInvite } from '#lib/features/homes/invites.server.js';
import { CURRENCIES, timeZones } from '#lib/home.js';
import { placeFromForm } from '#lib/features/weather/weather.js';
import {
	readHomeWeather,
	SAMPLE_MATCHES,
	searchPlaces,
	setHomeWeather
} from '#lib/features/weather/weather.server.js';
import type { Actions, PageServerLoad } from './$types';

export const _read = (async ({ locals }) => {
	const { household, me } = await getHousehold(locals);
	const isOwner = household.ownerIds.includes(me.id);
	return {
		isOwner,
		invites: isOwner ? await listInvites(locals, household.id) : [],
		weather: await readHomeWeather(locals),
		timeZones: timeZones(),
		currencies: CURRENCIES.map((currency) => ({ ...currency }))
	};
}) satisfies PageServerLoad;

const OWNERS_ONLY = 'Only the home’s owner can change this.';

export const actions: Actions = {
	rename: async ({ request, locals }) => {
		const { household } = await getHousehold(locals);
		const name = String((await request.formData()).get('name') ?? '').trim();
		if (name.length < HOME_NAME_MIN || name.length > HOME_NAME_MAX)
			return fail(400, {
				rename: { name, message: `Use ${HOME_NAME_MIN} to ${HOME_NAME_MAX} characters.` }
			});

		const { message } = await renameHome(locals, household.id, name);
		if (message) return fail(400, { rename: { name, message } });
		return { rename: { name, message: null, saved: true } };
	},

	/** Time zone and currency. A full reload follows, so every date and amount redraws. */
	place: async ({ request, locals }) => {
		const { household, me } = await getHousehold(locals);
		if (!household.ownerIds.includes(me.id))
			return fail(403, { place: { message: 'Only the home’s owner can change this.' } });
		const form = await request.formData();
		const place = {
			timeZone: String(form.get('timeZone') ?? ''),
			currency: String(form.get('currency') ?? '')
		};
		const { message } = await setHomePlace(locals, household.id, place);
		if (message) return fail(400, { place: { message } });
		return { place: { message: null, saved: true } };
	},

	/** Suburbs matching what was typed, to pick from (the weather on Today is for that one). */
	findPlace: async ({ request, locals }) => {
		const { household, me } = await getHousehold(locals);
		if (!household.ownerIds.includes(me.id))
			return fail(403, { findPlace: { suburb: '', matches: [], message: OWNERS_ONLY } });
		const suburb = String((await request.formData()).get('suburb') ?? '')
			.trim()
			.slice(0, 80);
		if (suburb.length < 2)
			return fail(400, { findPlace: { suburb, matches: [], message: 'Type a suburb or town.' } });
		try {
			const matches = locals.supabase
				? await searchPlaces(fetch, suburb, locals.home.timeZone)
				: SAMPLE_MATCHES.filter((match) =>
						match.name.toLowerCase().startsWith(suburb.toLowerCase())
					);
			return {
				findPlace: {
					suburb,
					matches,
					message: matches.length ? null : `Nothing called “${suburb}”. Try a nearby town.`
				}
			};
		} catch (problem) {
			console.error('[weather] search', problem instanceof Error ? problem.message : problem);
			return fail(503, {
				findPlace: { suburb, matches: [], message: 'Couldn’t search just now. Try again soon.' }
			});
		}
	},

	/** The suburb picked from the list, or `reset` to follow the time zone's city again. */
	weatherPlace: async ({ request, locals }) => {
		const { household, me } = await getHousehold(locals);
		if (!household.ownerIds.includes(me.id))
			return fail(403, { weatherPlace: { message: OWNERS_ONLY } });
		const form = await request.formData();
		const place = form.has('reset') ? null : placeFromForm(form);
		if (!place && !form.has('reset'))
			return fail(400, { weatherPlace: { message: 'Pick a place from the list.' } });
		const { message } = await setHomeWeather(locals, household.id, place);
		if (message) return fail(400, { weatherPlace: { message } });
		return { weatherPlace: { message: null, saved: true } };
	},

	/** A new invite link. Its token is shown once, here; the database keeps only a hash. */
	invite: async ({ request, locals, url }) => {
		const { household, me } = await getHousehold(locals);
		if (!household.ownerIds.includes(me.id))
			return fail(403, {
				invite: { link: null, message: 'Only the home’s owner can invite people.' }
			});
		const uses = Number((await request.formData()).get('uses'));
		const { token, message } = await createInvite(locals, household.id, uses);
		if (!token) return fail(400, { invite: { link: null, message } });
		return { invite: { link: inviteLink(url.origin, token), message: null } };
	},

	revoke: async ({ request, locals }) => {
		const id = String((await request.formData()).get('id') ?? '');
		const { message } = await revokeInvite(locals, id);
		if (message) return fail(400, { revoke: { message } });
		return { revoke: { message: null } };
	},

	leave: async ({ locals }) => {
		const { message } = await leaveHome(locals);
		if (message) return fail(400, { leave: { message } });
		redirect(303, '/setup');
	}
};
