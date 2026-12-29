<script lang="ts">
	/**
	 * What they're keeping track of, over time: one line, a dot each time, and a dashed line for
	 * where they're heading. The list under it says the same in words, so this is hidden from
	 * screen readers.
	 */
	import { formatDayLabel } from '#lib/time.js';
	import type { Mark, Measure } from './goal.js';
	import { FEELINGS, showMark } from './measure.js';

	let { measure, marks, today }: { measure: Measure; marks: Mark[]; today: string } = $props();

	const range = $derived.by(() => {
		if (measure.kind === 'feeling') return { low: 1, high: FEELINGS.length };
		const values = marks.map((mark) => mark.value).concat(measure.to ?? []);
		return { low: Math.min(...values), high: Math.max(...values) };
	});
	const at = (value: number) =>
		range.high === range.low ? 50 : 100 - ((value - range.low) / (range.high - range.low)) * 100;
	const points = $derived.by(() => {
		const first = Date.parse(marks[0].on);
		const days = Date.parse(marks.at(-1)!.on) - first || 1;
		return marks.map((mark) => ({
			id: mark.id,
			x: ((Date.parse(mark.on) - first) / days) * 100,
			y: at(mark.value)
		}));
	});
</script>

<div class="chart" aria-hidden="true">
	<div class="scale">
		<span>{showMark(measure, range.high)}</span>
		{#if range.high !== range.low}<span>{showMark(measure, range.low)}</span>{/if}
	</div>
	<div class="plot">
		<svg viewBox="0 0 100 100" preserveAspectRatio="none">
			{#if measure.to !== null}
				<line class="to" x1="0" x2="100" y1={at(measure.to)} y2={at(measure.to)} />
			{/if}
			<polyline points={points.map(({ x, y }) => `${x},${y}`).join(' ')} />
		</svg>
		{#each points as point (point.id)}
			<span class="dot" style:left="{point.x}%" style:top="{point.y}%"></span>
		{/each}
	</div>
	<div class="dates">
		<span>{formatDayLabel(marks[0].on, today)}</span>
		<span>{formatDayLabel(marks.at(-1)!.on, today)}</span>
	</div>
</div>

<style>
	.chart {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-s) var(--space-m);
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.scale {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.plot {
		position: relative;
		height: 140px;
		margin: 8px 6px;
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	polyline,
	line {
		fill: none;
		stroke: var(--colour-accent);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.to {
		stroke: var(--colour-text-faint);
		stroke-width: 1.5;
		stroke-dasharray: 2 6;
	}

	.dot {
		position: absolute;
		width: 10px;
		height: 10px;
		margin: -5px 0 0 -5px;
		border-radius: 50%;
		background: var(--colour-accent);
		box-shadow: 0 0 0 2px var(--colour-ground);
	}

	.dates {
		grid-column: 2;
		display: flex;
		justify-content: space-between;
	}
</style>
