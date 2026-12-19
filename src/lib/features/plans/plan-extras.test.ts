import { describe, expect, it } from 'vitest';
import { describeReveal, describeTimeLeft } from './describe.js';
import { pageTitle, revealAtFor, tidyLink } from './plan-extras.js';

describe('tidyLink', () => {
	it('adds https to a link typed without it', () => {
		expect(tidyLink('theoysterroom.com.au/booking')).toBe('https://theoysterroom.com.au/booking');
		expect(tidyLink('  https://example.com/a  ')).toBe('https://example.com/a');
	});

	it('turns down what isn’t a public web address', () => {
		expect(tidyLink('')).toBeNull();
		expect(tidyLink('not a link')).toBeNull();
		expect(tidyLink('localhost:3000')).toBeNull();
		expect(tidyLink('http://192.168.1.1/admin')).toBeNull();
		expect(tidyLink('javascript:alert(1)')).toBeNull();
	});
});

describe('pageTitle', () => {
	it('prefers the page’s og:title, tidied', () => {
		const html =
			'<head><title>Home | Venue</title><meta property="og:title" content="Booking for 2 &amp; dessert"></head>';
		expect(pageTitle(html)).toBe('Booking for 2 & dessert');
	});

	it('falls back to the title, and to nothing', () => {
		expect(pageTitle('<title>\n  The  Oyster Room </title>')).toBe('The Oyster Room');
		expect(pageTitle('<p>No title</p>')).toBeNull();
	});
});

describe('revealAtFor (Sydney)', () => {
	it('reveals when it starts, an hour before, that morning or the evening before', () => {
		expect(revealAtFor('2026-12-19', '19:00', false, 'start')).toBe('2026-12-19T08:00:00.000Z');
		expect(revealAtFor('2026-12-19', '19:00', false, 'hour')).toBe('2026-12-19T07:00:00.000Z');
		expect(revealAtFor('2026-12-19', '19:00', false, 'morning')).toBe('2026-12-18T21:00:00.000Z');
		expect(revealAtFor('2026-12-19', '19:00', false, 'day')).toBe('2026-12-18T07:00:00.000Z');
	});

	it('reveals an all-day plan from 8 that morning, not midnight', () => {
		expect(revealAtFor('2026-12-28', '', true, 'start')).toBe('2026-12-27T21:00:00.000Z');
		expect(revealAtFor('2026-12-28', '', true, 'hour')).toBe('2026-12-27T20:00:00.000Z');
	});

	it('never reveals "that morning" after a plan that starts earlier', () => {
		expect(revealAtFor('2026-12-19', '06:30', false, 'morning')).toBe('2026-12-18T19:30:00.000Z');
	});
});

describe('describing a reveal', () => {
	it('says when', () => {
		expect(describeReveal('2026-12-19T06:00:00.000Z', '2026-12-19')).toBe('at 5:00 pm');
		expect(describeReveal('2026-12-20T06:00:00.000Z', '2026-12-19')).toBe('tomorrow at 5:00 pm');
	});

	it('counts down the last day', () => {
		const now = new Date('2026-12-19T02:48:00.000Z');
		expect(describeTimeLeft('2026-12-19T06:00:00.000Z', now)).toBe('In 3 hours, 12 minutes');
		expect(describeTimeLeft('2026-12-19T03:48:00.000Z', now)).toBe('In 1 hour');
		expect(describeTimeLeft('2026-12-21T06:00:00.000Z', now)).toBeNull();
		expect(describeTimeLeft('2026-12-19T02:00:00.000Z', now)).toBeNull();
	});
});
