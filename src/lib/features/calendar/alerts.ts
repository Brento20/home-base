/**
 * The default alert: when Calendar reminds its owner of plans home base adds to the home base
 * calendar. One choice covers both kinds of plan, because "30 minutes before" an all-day plan
 * would go off at 11:30 the night before: all-day plans alert at 9 am instead, that day or the
 * day before.
 */
import type { AlertOffsets } from './ical-event.js';

/** The choices, in minutes before the start, as Calendar words them. The database allows only these. */
export const ALERTS = [
	{ minutes: 0, label: 'At time of event' },
	{ minutes: 5, label: '5 minutes before' },
	{ minutes: 10, label: '10 minutes before' },
	{ minutes: 15, label: '15 minutes before' },
	{ minutes: 30, label: '30 minutes before' },
	{ minutes: 60, label: '1 hour before' },
	{ minutes: 120, label: '2 hours before' },
	{ minutes: 1440, label: '1 day before' }
] as const;

const DAY = 1440;
const NINE_AM = 9 * 60;

/** A choice from the form: its minutes, null for none, or undefined when it isn't one of them. */
export function alertFrom(typed: string): number | null | undefined {
	if (typed === '') return null;
	return ALERTS.find((alert) => String(alert.minutes) === typed)?.minutes;
}

/** When the alert goes off, in minutes from the event's start (its first midnight if all-day). */
export function alertOffsets(minutes: number | null): AlertOffsets | null {
	if (minutes === null) return null;
	return { timed: 0 - minutes, allDay: minutes >= DAY ? NINE_AM - DAY : NINE_AM };
}
