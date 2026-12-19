/**
 * Reading an event's page (a link to tickets, a gig, a festival, a restaurant booking): the
 * page's own schema.org Event data when it has some, boiled down to a few lines for Claude to
 * read with the page's text. No server-only imports, so it's easy to test on its own.
 */

/** schema.org types that are events: Event itself, and MusicEvent, TheaterEvent, Festival… */
const isEventType = (type: unknown) => /(event|festival)$/i.test(String(type));

/** Finds a schema.org Event anywhere in a page's JSON-LD blocks. */
export function findEventData(html: string): Record<string, unknown> | null {
	const blocks = html.matchAll(
		/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
	);
	const search = (node: unknown): Record<string, unknown> | null => {
		if (Array.isArray(node)) {
			for (const child of node) {
				const found = search(child);
				if (found) return found;
			}
			return null;
		}
		if (!node || typeof node !== 'object') return null;
		const record = node as Record<string, unknown>;
		if ([record['@type']].flat().some(isEventType)) return record;
		return search(record['@graph']);
	};
	for (const [, json] of blocks) {
		try {
			const found = search(JSON.parse(json.trim()));
			if (found) return found;
		} catch {
			// One broken block shouldn't stop the others being read.
		}
	}
	return null;
}

const text = (value: unknown): string => {
	if (typeof value === 'string') return value.replace(/\s+/g, ' ').trim();
	if (Array.isArray(value)) return text(value[0]);
	if (value && typeof value === 'object') {
		const record = value as Record<string, unknown>;
		return text(record.name ?? record.streetAddress);
	}
	return '';
};

/** A place's name and address, from schema.org location (a Place, a PostalAddress, or text). */
function placeText(value: unknown): string {
	if (Array.isArray(value)) return placeText(value[0]);
	if (typeof value === 'string') return text(value);
	if (!value || typeof value !== 'object') return '';
	const place = value as Record<string, unknown>;
	const address = place.address;
	const addressText =
		typeof address === 'string'
			? address
			: address && typeof address === 'object'
				? ['streetAddress', 'addressLocality', 'addressRegion']
						.map((key) => text((address as Record<string, unknown>)[key]))
						.filter(Boolean)
						.join(', ')
				: '';
	return [text(place.name), addressText].filter(Boolean).join(', ');
}

/** The event's facts as a few plain lines ("Name: …", "Starts: …"), or '' if it has none. */
export function eventLines(data: Record<string, unknown> | null): string {
	if (!data) return '';
	const lines = [
		['Name', text(data.name)],
		['Starts', text(data.startDate)],
		['Ends', text(data.endDate)],
		['Doors', text(data.doorTime)],
		['Where', placeText(data.location)]
	];
	return lines
		.filter(([, value]) => value)
		.map(([label, value]) => `${label}: ${value.slice(0, 200)}`)
		.join('\n');
}
