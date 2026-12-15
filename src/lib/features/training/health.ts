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
	const match = raw.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
	return match ? Number(match[0]) : null;
}

/** A time from a Shortcut: ISO 8601 with an offset, as "Format Date" gives it. */
function timeFrom(raw: unknown): string | null {
	if (typeof raw !== 'string' || raw.length > 40) return null;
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
		if (!at || /^\d{4}-\d{2}-\d{2}$/.test(String(time).trim())) {
			dropped++;
			if (/^\d{4}-\d{2}-\d{2}$/.test(String(time).trim())) dateOnly ||= String(time).trim();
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
		.sort((a, b) => a.at.localeCompare(b.at));
	const energy = samples
		.filter((sample) => sample.kind === 'active_energy' && within(sample))
		.reduce((sum, sample) => sum + sample.value, 0);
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
		.sort((a, b) => a.at.localeCompare(b.at))
		.map((sample) => ({ date: sample.at.slice(0, 10), value: Math.round(sample.value) }));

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
