/**
 * The words for when the next game opens. The database works out the instant (2am in the home's
 * time zone, or the first moment after it on the night the clocks go forward); this only says it,
 * from that instant, so a daylight-saving night reads "at 3 am" rather than a wrong "2 am".
 */

const localDate = (moment: Date, zone: string) =>
	new Intl.DateTimeFormat('en-CA', {
		timeZone: zone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(moment);

/** "2 am", "3 am", "2:30 am": lower case, a space, minutes only when there are some. */
export function clockTime(moment: Date, zone: string) {
	const parts = new Intl.DateTimeFormat('en-AU', {
		timeZone: zone,
		hour: 'numeric',
		minute: '2-digit',
		hour12: true
	}).formatToParts(moment);
	const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
	const minute = part('minute');
	const period = part('dayPeriod').replace(/\./g, '').toLowerCase();
	return `${part('hour')}${minute === '00' ? '' : `:${minute}`} ${period}`;
}

/**
 * "Next game tomorrow", "Next game today" (just after midnight) or a weekday if further. The
 * hour isn't said: a game opening at 2am is simply there in the morning.
 */
export function nextGameLine(nextOpening: string | Date, now: string | Date, zone: string) {
	const opening = new Date(nextOpening);
	const today = localDate(new Date(now), zone);
	const day = localDate(opening, zone);
	const tomorrow = localDate(new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000), 'UTC');
	const when =
		day === today
			? 'today'
			: day === tomorrow
				? 'tomorrow'
				: `on ${new Intl.DateTimeFormat('en-AU', { timeZone: zone, weekday: 'long' }).format(opening)}`;
	return `Next game ${when}`;
}
