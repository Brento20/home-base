import { getHouseholdId } from '#lib/features/household/household.server.js';
import { aiConfigured, askWithSearch, jsonIn } from '#lib/server/ai.js';
import { samplePlaces } from '#lib/server/sample-data.js';
import { cityInZone } from '#lib/features/weather/weather.js';
import { findOnMap } from './map-pin.server.js';
import { placeKey, tidyPlace, type Place } from './place.js';

/**
 * Finding a plan's place online: Claude searches (three searches at most, near home) and
 * answers with the place's address, phone, website, menu and opening hours. Only the place's
 * name and suburb are sent, never who's going or anything else from the invite.
 *
 * Answers are kept for the home a month (public.place_lookups), so the same place twice is
 * free and instant; a miss is kept too, for a day, so a place that isn't online isn't searched
 * for on every keystroke.
 */

const KEEP_MS = 30 * 24 * 3_600_000;
const KEEP_MISS_MS = 24 * 3_600_000;

const SYSTEM = `You find a place for a household planning app in Australia: a restaurant, bar, venue, park, shop or someone's suburb. Search the web for it, near the city given, and answer with ONE JSON object and nothing after it:
{"found": true or false, "name": "...", "address": "street address, suburb", "phone": "as the place lists it, or empty", "website": "its own website, or empty", "menu": "a link to its menu, or empty", "hours": [{"day": 0-6 (0 is Sunday), "opens": "HH:MM", "closes": "HH:MM"}], "source": "the site these details came from"}

Rules:
- Only details you found for this exact place. Never guess a phone number, a link or hours. Leave anything you didn't find empty (hours: []).
- Prefer the place's own website, then its Google or booking listing.
- If you can't tell which place it is, or it's a person's home, answer {"found": false}.
- Times in 24 hours. A place open past midnight closes at, say, "01:00".`;

interface Answer {
	found?: boolean;
	name?: string;
	address?: string;
	phone?: string;
	website?: string;
	menu?: string;
	hours?: unknown[];
	source?: string;
}

/** Can a place be looked up here at all (AI on, or sample mode)? */
export const canLookUp = (locals: App.Locals) => !locals.supabase || aiConfigured;

/** Finds a place by what was typed or read ("The Oyster Room, Surry Hills"); null if not found. */
export async function lookupPlace(locals: App.Locals, query: string): Promise<Place | null> {
	const typed = query.replace(/\s+/g, ' ').trim().slice(0, 160);
	const key = placeKey(typed);
	if (key.length < 3) return null;
	const { supabase } = locals;
	if (!supabase) return samplePlaces[key] ?? null;
	if (!aiConfigured) return null;

	const householdId = await getHouseholdId(locals);
	const { data: kept } = await supabase
		.from('place_lookups')
		.select('place, looked_up_at')
		.eq('household_id', householdId)
		.eq('query_key', key)
		.maybeSingle();
	if (kept) {
		const age = Date.now() - new Date(kept.looked_up_at as string).getTime();
		if (age < (kept.place ? KEEP_MS : KEEP_MISS_MS)) return tidyPlace(kept.place);
	}

	const city = cityInZone(locals.home.timeZone) ?? undefined;
	const country = locals.home.timeZone.startsWith('Australia/') ? 'AU' : undefined;
	const answer = await askWithSearch({
		system: SYSTEM,
		content: `Find this place: ${typed}${city ? `\nNear: ${city}` : ''}`,
		maxUses: 3,
		near: {
			city,
			country,
			timezone: locals.home.timeZone
		}
	});
	if (!answer) return null; // A hiccup isn't a miss: don't keep it.
	const read = jsonIn<Answer>(answer.text);
	// Where it came from: a page it actually cited, over whatever it said.
	const cited = answer.sources.map((url) => {
		try {
			return new URL(url).hostname;
		} catch {
			return '';
		}
	});
	const found =
		read?.found === false
			? null
			: tidyPlace({ ...read, source: cited.find(Boolean) ?? read?.source });
	const point = found && (await findOnMap(found, country));
	const place = found && { ...found, ...(point ? { point } : {}) };

	await supabase
		.from('place_lookups')
		.upsert(
			{ household_id: householdId, query_key: key, place, looked_up_at: new Date().toISOString() },
			{ onConflict: 'household_id,query_key' }
		);
	return place;
}
