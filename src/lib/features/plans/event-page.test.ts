import { describe, expect, it } from 'vitest';
import { eventLines, findEventData } from './event-page.js';

const page = (json: unknown) =>
	`<html><head><script type="application/ld+json">${JSON.stringify(json)}</script></head></html>`;

describe('findEventData', () => {
	it('finds a MusicEvent in a graph', () => {
		const html = page({
			'@context': 'https://schema.org',
			'@graph': [
				{ '@type': 'WebPage', name: 'Tickets' },
				{
					'@type': 'MusicEvent',
					name: 'Laneway Festival',
					startDate: '2027-02-06T12:00',
					location: {
						'@type': 'Place',
						name: 'Centennial Park',
						address: { addressLocality: 'Sydney', addressRegion: 'NSW' }
					}
				}
			]
		});
		expect(eventLines(findEventData(html))).toBe(
			'Name: Laneway Festival\nStarts: 2027-02-06T12:00\nWhere: Centennial Park, Sydney, NSW'
		);
	});

	it('is null for a page with no event', () => {
		expect(findEventData(page({ '@type': 'Recipe', name: 'Pavlova' }))).toBeNull();
		expect(findEventData('<script type="application/ld+json">{broken</script>')).toBeNull();
		expect(eventLines(null)).toBe('');
	});
});
