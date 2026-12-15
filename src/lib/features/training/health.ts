import { todayISO } from '#lib/time.js';

/**
 * Heart rate and energy from Apple Health, sent by an iPhone Shortcut (src/routes/health), and
 * what home base makes of them: a workout's average and top heart rate and the energy it took,
 * and resting heart rate as a trend. Owner-only, like body measurements; Claude sees only
 * summaries, never the readings.
 */

export type HealthKind = 'heart_rate' | 'active_energy' | 'resting_heart_rate';

export interface HealthSample {
	kind: HealthKind;
	/** ISO time. */
	at: string;
	/** Beats a minute, or kilocalories. */
	value: number;
}

/** What each kind may be, so a typo in a Shortcut can't land a 900 bpm reading. */
const RANGE: Record<HealthKind, [number, number]> = {
	heart_rate: [25, 250],
	resting_heart_rate: [25, 150],
	active_energy: [0, 1000]
};

/** The most a Shortcut may send at once (a long day of heart rate is a few thousand). */
export const MAX_SAMPLES = 5000;

/** A number from a Shortcut: 72, "72", "72 count/min", "1,234.5 kJ". */
function numberFrom(raw: unknown): number | null {
	if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
	if (typeof raw !== 'string') return null;
	// The usual case, a bare number, without a regex (a day of heart rate is thousands of lines,
	// and the Worker has 10 ms of CPU for all of them).
	const plain = Number(raw);
	if (raw !== '' && Number.isFinite(plain)) return plain;
	const match = raw.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
	return match ? Number(match[0]) : null;
}

/** ISO 8601 with a time and an offset ("2026-12-16T01:44:12+11:00", or Z): passed on as is. */
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

/** A time from a Shortcut: ISO 8601 with an offset, as "Format Date" gives it. */
function timeFrom(raw: unknown): string | null {
	if (typeof raw !== 'string' || raw.length > 40) return null;
	if (ISO_TIME.test(raw)) return raw;
	const time = Date.parse(raw);
	return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

/**
 * The Shortcut's post, checked. Each kind (`heart_rate`, `active_energy`, `resting_heart_rate`)
 * is either text, a line a reading as "time | value | unit" (what Combine Text makes, and the
 * easiest thing to build in Shortcuts), a list of such lines (Repeat Results sent straight), or
 * a list of `{t, v, u}`; or there's one `samples` list with `kind` on each. Energy in kJ (the
 * Australian default) becomes kcal. Anything odd is left out, not guessed at, and `note` says
 * in plain words what didn't fit, so the person can fix their Shortcut (it's shown on
 * Preferences › Apple Health and in the Shortcut's result).
 */
export function checkHealthPost(body: unknown): { samples: HealthSample[]; note: string | null } {
	if (!body || typeof body !== 'object' || Array.isArray(body))
		return {
			samples: [],
			note: 'Nothing came through. In Get Contents of URL, set Request Body to JSON.'
		};
	const record = body as Record<string, unknown>;
	const raw: { kind: unknown; entry: unknown }[] = [];
	let fields = 0;
	let noBar = '';
	const fromLine = (kind: string, line: string) => {
		if (!line.trim()) return;
		if (!line.includes('|')) {
			noBar ||= line.trim().slice(0, 40);
			return;
		}
		const [t, v, u] = line.split('|').map((part) => part.trim());
		raw.push({ kind, entry: { t, v, u } });
	};
	for (const kind of Object.keys(RANGE)) {
		const given = record[kind];
		if (given === undefined || given === null) continue;
		fields++;
		if (typeof given === 'string') {
			for (const line of given.split(/\r?\n|\u2028/).slice(0, MAX_SAMPLES)) fromLine(kind, line);
		} else if (Array.isArray(given)) {
			for (const entry of given.slice(0, MAX_SAMPLES))
				if (typeof entry === 'string') fromLine(kind, entry);
				else raw.push({ kind, entry });
		}
	}
	if (Array.isArray(record.samples)) {
		fields++;
		for (const entry of record.samples as unknown[])
			raw.push({ kind: (entry as Record<string, unknown>)?.kind, entry });
	}
	if (!fields)
		return {
			samples: [],
			note: `Nothing came through${
				Object.keys(record).length ? ` (it sent ${Object.keys(record).slice(0, 4).join(', ')})` : ''
			}. Name the JSON fields heart_rate, active_energy and resting_heart_rate.`
		};

	const samples: HealthSample[] = [];
	let dateOnly = '';
	let badTime = '';
	let badValue = '';
	let dropped = 0;
	for (const { kind, entry } of raw.slice(0, MAX_SAMPLES)) {
		if (typeof kind !== 'string' || !(kind in RANGE) || !entry || typeof entry !== 'object')
			continue;
		const item = entry as Record<string, unknown>;
		const time = item.t ?? item.at ?? item.date;
		const at = timeFrom(time);
		let value = numberFrom(item.v ?? item.value);
		// A date alone ("2026-12-16") reads as midnight: no good for matching a workout.
		const day = at !== time && /^\d{4}-\d{2}-\d{2}$/.test(String(time).trim());
		if (!at || day) {
			dropped++;
			if (day) dateOnly ||= String(time).trim();
			else badTime ||= String(time ?? '').slice(0, 40);
			continue;
		}
		if (value === null) {
			dropped++;
			badValue ||= String(item.v ?? item.value ?? '').slice(0, 40);
			continue;
		}
		const unit = String(item.u ?? item.unit ?? (typeof item.v === 'string' ? item.v : ''));
		if (kind === 'active_energy' && /kj/i.test(unit)) value = value / 4.184;
		const [low, high] = RANGE[kind as HealthKind];
		if (value < low || value > high) continue;
		samples.push({ kind: kind as HealthKind, at, value: Math.round(value * 10) / 10 });
	}

	const notes: string[] = [];
	if (dateOnly)
		notes.push(
			`The times had no time of day (like “${dateOnly}”). Tap Start Date in the Text action and turn on Include ISO 8601 Time.`
		);
	if (badTime)
		notes.push(
			`Couldn’t read the times (like “${badTime}”). Tap Start Date in the Text action, set Date Format to ISO 8601 and turn on Include ISO 8601 Time.`
		);
	if (badValue)
		notes.push(`Couldn’t read the values (like “${badValue}”). Use Repeat Item’s Value.`);
	if (noBar)
		notes.push(`Each line needs “ | ” between the time and the value (it sent “${noBar}”).`);
	if (!raw.length && !noBar)
		notes.push(
			'The Shortcut found no readings. In Settings › Health › Data Access & Devices › Shortcuts, allow Heart Rate, Active Energy and Resting Heart Rate.'
		);
	if (dropped && samples.length) notes.unshift(`Kept ${samples.length}, left out ${dropped}.`);
	return { samples, note: notes.length ? notes.join(' ') : null };
}

/** Just the readings (see checkHealthPost). */
export const readHealthPost = (body: unknown) => checkHealthPost(body).samples;

export interface WorkoutHeart {
	average: number | null;
	max: number | null;
	/** Kilocalories over the workout. */
	energy: number | null;
	/** Heart rate through the workout, a point every minute or so, for its line. */
	line: { minute: number; bpm: number }[];
}

/**
 * Energy burned between two times. Readings can be fine-grained (one every few seconds) or an
 * hour's total (the Shortcut groups energy by hour, to keep a day's post small): each reading
 * covers the time until the next one, at most an hour, and counts for the part inside the range.
 */
function energyBetween(samples: HealthSample[], start: number, end: number) {
	const readings = samples
		.filter((sample) => sample.kind === 'active_energy')
		.map((sample) => ({ at: Date.parse(sample.at), value: sample.value }))
		.sort((a, b) => a.at - b.at);
	let total = 0;
	readings.forEach((reading, index) => {
		const next = readings[index + 1]?.at;
		const onTheHour = reading.at % 3_600_000 === 0;
		const span =
			next !== undefined ? Math.min(next - reading.at, 3_600_000) : onTheHour ? 3_600_000 : 60_000;
		const from = Math.max(start, reading.at);
		const to = Math.min(end, reading.at + Math.max(span, 1));
		if (to > from) total += (reading.value * (to - from)) / Math.max(span, 1);
		else if (span <= 1 && reading.at >= start && reading.at <= end) total += reading.value;
	});
	return total;
}

/** A workout's heart and energy, from the readings between its start and end. */
export function workoutHeart(
	samples: HealthSample[],
	startedAt: string,
	endedAt: string | null
): WorkoutHeart | null {
	const start = Date.parse(startedAt);
	const end = endedAt ? Date.parse(endedAt) : start + 90 * 60_000;
	const within = (sample: HealthSample) => {
		const at = Date.parse(sample.at);
		return at >= start && at <= end;
	};
	const beats = samples
		.filter((sample) => sample.kind === 'heart_rate' && within(sample))
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
	const energy = energyBetween(samples, start, end);
	if (!beats.length && !energy) return null;

	// One point a minute at most (the Watch samples every few seconds in a workout).
	const byMinute = new Map<number, number[]>();
	for (const sample of beats) {
		const minute = Math.floor((Date.parse(sample.at) - start) / 60_000);
		byMinute.set(minute, [...(byMinute.get(minute) ?? []), sample.value]);
	}
	const line = [...byMinute].map(([minute, values]) => ({
		minute,
		bpm: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
	}));
	return {
		average: beats.length
			? Math.round(beats.reduce((sum, sample) => sum + sample.value, 0) / beats.length)
			: null,
		max: beats.length ? Math.round(Math.max(...beats.map((sample) => sample.value))) : null,
		energy: energy ? Math.round(energy) : null,
		line
	};
}

/** Resting heart rate: the latest week's average, and how it compares with the four before. */
export function restingTrend(samples: HealthSample[], now = Date.now()) {
	const resting = samples.filter((sample) => sample.kind === 'resting_heart_rate');
	const averageOf = (from: number, to: number) => {
		const values = resting
			.filter((sample) => {
				const at = Date.parse(sample.at);
				return at > now - from * 86_400_000 && at <= now - to * 86_400_000;
			})
			.map((sample) => sample.value);
		return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
	};
	const week = averageOf(7, 0);
	const before = averageOf(35, 7);
	if (week === null) return null;
	return {
		bpm: Math.round(week),
		change: before === null ? null : Math.round(week - before)
	};
}

/** Each day's resting heart rate, oldest first, for its line on Body. */
export const restingSeries = (samples: HealthSample[]) =>
	samples
		.filter((sample) => sample.kind === 'resting_heart_rate')
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
		// The home's own day: a 6 am reading in Sydney is the day before in UTC.
		.map((sample) => ({ date: todayISO(new Date(sample.at)), value: Math.round(sample.value) }));

/** What Claude is told, in plain facts, when the person lets it use their numbers. */
export function heartFacts(
	samples: HealthSample[],
	workouts: { startedAt: string; endedAt: string | null }[],
	now = Date.now()
): string[] {
	const facts: string[] = [];
	const resting = restingTrend(samples, now);
	if (resting)
		facts.push(
			`Resting heart rate ${resting.bpm} bpm this week${
				resting.change
					? ` (${resting.change > 0 ? 'up' : 'down'} ${Math.abs(resting.change)} on the month before)`
					: ''
			}`
		);
	const recent = workouts
		.filter((workout) => Date.parse(workout.startedAt) > now - 14 * 86_400_000)
		.map((workout) => workoutHeart(samples, workout.startedAt, workout.endedAt)?.average)
		.filter((average): average is number => typeof average === 'number');
	if (recent.length)
		facts.push(
			`Average heart rate in sessions over the last two weeks: ${Math.round(
				recent.reduce((sum, value) => sum + value, 0) / recent.length
			)} bpm`
		);
	return facts;
}
