/**
 * Axes for the app's charts (Money's reports, Training): gridlines on tidy numbers, so a chart
 * reads "500, 1k" or "80, 85 kg" rather than "463.2".
 */

const STEPS = [1, 2, 2.5, 5, 10];

/** A round number at or above `max`, for a chart that starts at zero. */
export function niceTop(max: number, fallback = 1) {
	if (!(max > 0)) return fallback;
	const magnitude = 10 ** Math.floor(Math.log10(max));
	return (STEPS.find((step) => step * magnitude >= max) ?? 10) * magnitude;
}

/**
 * A tidy range around values that don't start at zero (a bodyweight, a lift): the gridline
 * step is a round number, and the range is at least `minSpan` wide so a flat line stays flat.
 */
export function niceRange(
	values: number[],
	minSpan = 1
): { low: number; high: number; step: number } {
	const finite = values.filter(Number.isFinite);
	if (!finite.length) return { low: 0, high: minSpan, step: minSpan / 2 };
	let low = Math.min(...finite);
	let high = Math.max(...finite);
	if (high - low < minSpan) {
		const middle = (high + low) / 2;
		low = middle - minSpan / 2;
		high = middle + minSpan / 2;
	}
	const step = niceTop((high - low) / 2);
	return { low: Math.floor(low / step) * step, high: Math.ceil(high / step) * step, step };
}

/** A column in a ColumnChart. */
export interface Column {
	/** Stable key (a date). */
	key: string;
	/** Under the column, and in the readout. */
	label: string;
	value: number;
	/** Not happened yet: drawn, but left out of the average. */
	future?: boolean;
}

/** A point on a LineChart. `x` spaces points by time (days); without it they're evenly spaced. */
export interface LinePoint {
	key: string;
	label: string;
	value: number;
	x?: number;
}
