/**
 * The small, pure parts of a plan's extras, kept apart from the server code so they can be
 * tested: tidying a typed link, reading a linked page's title, and when a surprise reveals itself.
 */
import { isPublicUrl } from '#lib/features/recipes/recipe-page.js';
import { addDays, zonedToInstant } from '#lib/time.js';
import type { RevealWhen } from './plan-input.js';

/** A link as typed: "theoysterroom.com.au/booking" becomes https://…; null if it isn't one. */
export function tidyLink(text: string): string | null {
	const typed = text.trim();
	if (!typed) return null;
	try {
		const url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
		if (!isPublicUrl(url) || !url.hostname.includes('.')) return null;
		return url.href;
	} catch {
		return null;
	}
}

/** A page's own name for itself: its og:title, else its <title>, tidied. */
export function pageTitle(html: string): string | null {
	const og =
		html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
		html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1];
	const raw = og ?? html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
	if (!raw) return null;
	const text = raw
		.replace(/&amp;/g, '&')
		.replace(/&#39;|&#x27;|&rsquo;/g, '’')
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&nbsp;/g, ' ')
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
		.replace(/\s+/g, ' ')
		.trim();
	return text ? text.slice(0, 160) : null;
}

/** When a surprise reveals itself, from when the plan starts. */
export function revealAtFor(
	date: string,
	startTime: string,
	allDay: boolean,
	when: RevealWhen
): string {
	// An all-day plan "starts" at 8 in the morning: nobody's up for a midnight reveal.
	const start = zonedToInstant(date, allDay ? '08:00' : startTime);
	if (when === 'hour') return new Date(start.getTime() - 3_600_000).toISOString();
	if (when === 'morning') {
		const morning = zonedToInstant(date, '08:00');
		return (morning < start ? morning : start).toISOString();
	}
	if (when === 'day') return zonedToInstant(addDays(date, -1), '18:00').toISOString();
	return start.toISOString();
}
