<script lang="ts">
	/**
	 * Spending pace: the running total through one period, drawn over the period before (or the
	 * other range, in Compare), day by day, so you can see at a glance whether you're ahead or
	 * behind, as in the Screen Time and Health comparisons. The app's LineChart
	 * (src/lib/ui/charts), drawn in steps from zero, with money for numbers.
	 */
	import LineChart from '#lib/ui/charts/LineChart.svelte';
	import type { LinePoint } from '#lib/ui/charts/scale.js';
	import { formatMoney, formatMoneyShort } from './money.js';

	interface Props {
		/** Running totals, one per day: the line in front. May stop early (this month, at today). */
		now: number[];
		/** The line it's measured against. */
		before: number[];
		nowLabel: string;
		beforeLabel: string;
		colour?: string;
	}

	let { now, before, nowLabel, beforeLabel, colour = 'var(--chart-1)' }: Props = $props();

	const asPoints = (values: number[]): LinePoint[] =>
		values.map((value, day) => ({ key: String(day), label: `Day ${day + 1}`, value, x: day }));
	// The x axis runs the whole period, even when this one has only just begun.
	const days = $derived(Math.max(now.length, before.length, 2));
	const nowPoints = $derived(asPoints(now));
	const beforePoints = $derived(asPoints(before));

	function summary(point: LinePoint | null, compared: LinePoint | null) {
		if (!now.length) return 'Nothing spent yet.';
		const at = point ?? nowPoints.at(-1)!;
		const when = point === null ? 'so far' : `by day ${(at.x ?? 0) + 1}`;
		const beforeAt = compared?.value ?? 0;
		const gap = at.value - beforeAt;
		if (!before.length || beforeAt === 0) return `${formatMoney(at.value)} ${when}.`;
		if (Math.abs(gap) < 100) return `${formatMoney(at.value)} ${when}, level with ${beforeLabel}.`;
		return `${formatMoney(at.value)} ${when}, ${formatMoney(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than ${beforeLabel}.`;
	}
</script>

<LineChart
	points={nowPoints}
	before={beforePoints}
	{colour}
	title="Running total: {nowLabel} against {beforeLabel}"
	format={formatMoney}
	formatShort={formatMoneyShort}
	{summary}
	legend={[nowLabel, beforeLabel]}
	step
	zero
	emptyTop={10000}
	xDomain={[0, days - 1]}
	xLabel={(day) => `Day ${Math.round(day) + 1}`}
	headings={['Day', nowLabel, beforeLabel]}
/>
