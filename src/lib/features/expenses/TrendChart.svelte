<script lang="ts">
	/**
	 * Spending over time as thin columns, one per day, week or month, with a dashed line at the
	 * average: the app's ColumnChart (src/lib/ui/charts), with money for numbers.
	 */
	import ColumnChart from '#lib/ui/charts/ColumnChart.svelte';
	import { formatMoney, formatMoneyShort } from './money.js';
	import type { SeriesPoint } from './report.js';

	interface Props {
		series: SeriesPoint[];
		bucket: 'day' | 'week' | 'month';
		colour: string;
		/** What the chart shows, e.g. "Spending" or "Groceries". */
		title: string;
		/** Columns after this date haven't happened yet, so they're left out of the average. */
		today?: string;
	}

	let { series, bucket, colour, title, today }: Props = $props();

	const unit = $derived(bucket === 'day' ? 'day' : bucket === 'week' ? 'week of' : 'month');
	const columns = $derived(
		series.map((point) => ({
			key: point.start,
			label: point.label,
			value: point.cents,
			future: Boolean(today && point.start > today)
		}))
	);
</script>

<ColumnChart
	{columns}
	{colour}
	title="{title} by {unit}"
	format={formatMoney}
	formatShort={formatMoneyShort}
	idle="Tap a {bucket === 'week' ? 'week' : bucket} to see its total"
	readout={(column) =>
		`${bucket === 'week' ? 'Week of ' : ''}${column.label}: ${formatMoney(column.value)}`}
	headings={['Period', 'Spent']}
	emptyTop={10000}
/>
