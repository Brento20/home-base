/**
 * Body measurements, kept in the person's Hevy (one entry a day) and read from there: weight,
 * body fat and a few tape measurements. Used for a trend line on Training, and (if they allow it)
 * given to Claude when planning, so it can weigh conditioning and volume with the whole picture.
 * Never commented on: the numbers inform the plan, they're not judged.
 */

/** The measurements home base asks for, as Hevy names them, with how they read. */
export const MEASURES = [
	{ key: 'weight_kg', label: 'Weight', unit: 'kg', main: true, min: 20, max: 350, step: 0.1 },
	{ key: 'fat_percent', label: 'Body fat', unit: '%', main: true, min: 2, max: 70, step: 0.1 },
	{ key: 'waist', label: 'Waist', unit: 'cm', main: true, min: 30, max: 250, step: 0.5 },
	{ key: 'chest_cm', label: 'Chest', unit: 'cm', main: false, min: 40, max: 250, step: 0.5 },
	{ key: 'hips', label: 'Hips', unit: 'cm', main: false, min: 40, max: 250, step: 0.5 },
	{ key: 'left_bicep_cm', label: 'Arm', unit: 'cm', main: false, min: 10, max: 80, step: 0.5 },
	{ key: 'left_thigh', label: 'Thigh', unit: 'cm', main: false, min: 20, max: 120, step: 0.5 }
] as const;

export type MeasureKey = (typeof MEASURES)[number]['key'];

export interface BodyEntry {
	date: string;
	values: Partial<Record<MeasureKey, number>>;
}

/** An entry as Hevy sends it: only the measures above, only real numbers. */
export function readBody(raw: unknown): BodyEntry | null {
	if (!raw || typeof raw !== 'object') return null;
	const entry = raw as Record<string, unknown>;
	if (typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) return null;
	const values: BodyEntry['values'] = {};
	for (const { key } of MEASURES) {
		const value = entry[key];
		if (typeof value === 'number' && Number.isFinite(value) && value > 0) values[key] = value;
	}
	return { date: entry.date, values };
}

/** The form's numbers, checked; empty fields stay out. Null when nothing was filled in. */
export function bodyFromForm(form: FormData): Partial<Record<MeasureKey, number>> | null {
	const values: Partial<Record<MeasureKey, number>> = {};
	for (const { key, min, max } of MEASURES) {
		const typed = String(form.get(key) ?? '').trim();
		if (!typed) continue;
		const value = Number(typed.replace(',', '.'));
		if (!Number.isFinite(value) || value < min || value > max) return null;
		values[key] = Math.round(value * 10) / 10;
	}
	return Object.keys(values).length ? values : null;
}

/** Each measure's latest value, and its change over about the last six weeks. */
export function latest(entries: BodyEntry[], today: string) {
	const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
	const sixWeeks = new Date(Date.parse(today) - 42 * 86_400_000).toISOString().slice(0, 10);
	const result: Partial<
		Record<MeasureKey, { value: number; date: string; change: number | null }>
	> = {};
	for (const { key } of MEASURES) {
		const newest = sorted.find((entry) => entry.values[key] !== undefined);
		if (!newest) continue;
		const older =
			sorted.filter((entry) => entry.date <= sixWeeks && entry.values[key] !== undefined)[0] ??
			sorted.filter((entry) => entry.values[key] !== undefined).at(-1);
		const change =
			older && older.date !== newest.date
				? Math.round((newest.values[key]! - older.values[key]!) * 10) / 10
				: null;
		result[key] = { value: newest.values[key]!, date: newest.date, change };
	}
	return result;
}

/** A measure's history, oldest first, for the trend line. */
export const series = (entries: BodyEntry[], key: MeasureKey) =>
	[...entries]
		.filter((entry) => entry.values[key] !== undefined)
		.sort((a, b) => a.date.localeCompare(b.date))
		.map((entry) => ({ date: entry.date, value: entry.values[key]! }));

/** What Claude is told, in plain facts: "Height 180 cm. Weight 82.4 kg (down 1.2 kg in 6 weeks)…" */
export function bodyFacts(entries: BodyEntry[], heightCm: number | null, today: string): string[] {
	const now = latest(entries, today);
	const facts: string[] = [];
	if (heightCm) facts.push(`Height ${heightCm} cm`);
	for (const { key, label, unit } of MEASURES) {
		const reading = now[key];
		if (!reading) continue;
		const change =
			reading.change === null || reading.change === 0
				? ''
				: ` (${reading.change > 0 ? 'up' : 'down'} ${Math.abs(reading.change)} ${unit} in about 6 weeks)`;
		facts.push(`${label} ${reading.value} ${unit}${change}`);
	}
	return facts;
}
