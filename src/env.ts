import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => (value ? value : undefined);

/**
 * All optional. Leave the Supabase pair unset and the app runs on in-memory sample data, so the
 * visual shell works before a Supabase project exists. Leave the Anthropic key unset and the AI
 * helpers (recipe import, quick add, receipt scan, the weekly line on Today) simply don't show.
 */
export const variables = defineEnvVars({
	SUPABASE_URL: {
		description: 'Project URL from Supabase › Project Settings › API',
		schema: optional
	},
	SUPABASE_PUBLISHABLE_KEY: {
		description: 'Publishable (anon) key from Supabase › Project Settings › API keys',
		schema: optional
	},
	ANTHROPIC_API_KEY: {
		description:
			'Claude API key from platform.claude.com › API keys. Optional: without it, the AI helpers hide and every form works by hand.',
		schema: optional
	},
	NOTES_KEY: {
		description:
			'Locks secret notes in the database: 32 random bytes, base64 (openssl rand -base64 32). Optional: without it secret notes are stored as typed. Lose it and locked notes can’t be read.',
		schema: optional
	},
	VAPID_PUBLIC_KEY: {
		description:
			'Phone notifications: the public half of the app’s push key pair (npm run push:keys). Optional: without the pair, the notification centre still works and phones just aren’t offered notifications.',
		schema: optional
	},
	VAPID_PRIVATE_KEY: {
		description:
			'Phone notifications: the private half of the push key pair (npm run push:keys). Keep it secret: a Cloudflare secret, never in the code.',
		schema: optional
	},
	VAPID_SUBJECT: {
		description:
			'Phone notifications: how push services can reach you about this app, as mailto:you@example.com. Optional: defaults to the feedback address.',
		schema: optional
	},
	SUPABASE_SECRET_KEY: {
		description:
			'Calendar sync and task reminders: a secret key from Supabase › Project Settings › API keys (sb_secret_…), so the scheduled job can bring in calendars with nobody signed in. Keep it secret: a Cloudflare secret, never in the code. Optional: without it, calendars can’t be connected and reminders aren’t sent.',
		schema: optional
	},
	GOOGLE_ROUTES_KEY: {
		description:
			'Leave by on a plan: a Google Routes API key (Google Cloud › APIs & Services › Credentials), restricted to the Routes API. Keep it secret: a Cloudflare secret, never in the code. Optional: without it, plans offer Directions without a leave-by time.',
		schema: optional
	},
	GOOGLE_ROUTES_URL: {
		description: 'Only for tests: points Leave by at a stand-in Routes server.',
		schema: optional
	},
	MAP_SEARCH_URL: {
		description:
			'Map pins for found places: another Nominatim server to search, or "off" to stop searching (OpenStreetMap can ask apps to). Optional: defaults to OpenStreetMap’s own.',
		schema: optional
	},
	CALDAV_URL: {
		description: 'Only for tests: points calendar sync at a stand-in CalDAV server.',
		schema: optional
	},
	ANTHROPIC_BASE_URL: {
		description: 'Only for tests: points the AI helpers at a stand-in server.',
		schema: optional
	}
});
