<script lang="ts">
	/**
	 * Amounts over time as thin columns, one per day, week or month, with a dashed line at the
	 * average (as in Apple's Health): the chart Money's reports use, shared so every chart in the
	 * app reads the same. Hover or tap a column to read it above the chart; the columns rise from
	 * the baseline when the chart comes into view. A hidden table gives screen readers the same
	 * numbers.
	 */
	import { reveal } from '#lib/ui/reveal.js';
	import { niceTop, type Column } from './scale.js';

	interface Props {
		columns: Column[];
		colour: string;
		/** What the chart shows, for screen readers ("Spending by week"). */
		title: string;
		/** A value in full, for the readout and the table ("$12.50", "3.2 t"). */
		format: (value: number) => string;
		/** A value on the axis ("$1k", "3 t"). */
		formatShort?: (value: number) => string;
		/** The readout before a column is picked. */
		idle: string;
		/** The readout for a picked column. Defaults to "label: value". */
		readout?: (column: Column) => string;
		/** The table's column headings. */
		headings?: [string, string];
		/** Show the dashed average line. */
		average?: boolean;
		/** The axis top when every column is empty. */
		emptyTop?: number;
	}

	let {
		columns,
		colour,
		title,
		format,
		formatShort = format,
		idle,
		readout = (column) => `${column.label}: ${format(column.value)}`,
		headings = ['Period', 'Amount'],
		average: showAverage = true,
		emptyTop = 1
	}: Props = $props();

	const W = 340;
	const H = 150;
	const PAD_TOP = 8;
	const PAD_BOTTOM = 22;
	const PAD_LEFT = 44;
	const plotH = H - PAD_TOP - PAD_BOTTOM;
	const plotW = W - PAD_LEFT;

	let active = $state<number | null>(null);

	const top = $derived(niceTop(Math.max(...columns.map((column) => column.value), 0), emptyTop));

	// The average per column, over the columns that have happened.
	const average = $derived.by(() => {
		const past = columns.filter((column) => !column.future);
		return past.length ? past.reduce((sum, column) => sum + column.value, 0) / past.length : 0;
	});

	// The average's label goes at whichever end has the shorter columns, clear of them if it can be.
	const labelLeft = $derived(
		(columns[0]?.value ?? 0) < Math.max(0, ...columns.slice(-2).map((column) => column.value))
	);

	const slot = $derived(plotW / Math.max(columns.length, 1));
	// Thin columns with a gap between them; never wider than 18 units.
	const barW = $derived(Math.max(2, Math.min(18, slot - 2)));
	const y = (value: number) => PAD_TOP + plotH - (value / top) * plotH;

	/** Column path with rounded top corners, flat on the baseline. */
	function column(x: number, value: number) {
		const height = (value / top) * plotH;
		if (height <= 0) return '';
		const r = Math.min(4, barW / 2, height);
		const base = PAD_TOP + plotH;
		const yTop = base - height;
		return `M${x} ${base}V${yTop + r}Q${x} ${yTop} ${x + r} ${yTop}H${x + barW - r}Q${x + barW} ${yTop} ${x + barW} ${yTop + r}V${base}Z`;
	}

	const labelIndexes = $derived(
		columns.length <= 1
			? [0]
			: [...new Set([0, Math.floor((columns.length - 1) / 2), columns.length - 1])]
	);
	const said = $derived(active === null ? idle : readout(columns[active]));
</script>

<figure class="columns">
	<p class="readout" aria-live="polite">{said}</p>
	<svg viewBox="0 0 {W} {H}" role="img" aria-label={title} use:reveal>
		<g class="grid">
			{#each [top / 2, top] as tick (tick)}
				<line x1={PAD_LEFT} x2={W} y1={y(tick)} y2={y(tick)} />
				<text x={PAD_LEFT - 6} y={y(tick) + 3.5} text-anchor="end">{formatShort(tick)}</text>
			{/each}
			<line class="baseline" x1={PAD_LEFT} x2={W} y1={PAD_TOP + plotH} y2={PAD_TOP + plotH} />
		</g>

		{#each columns as point, index (point.key)}
			{@const x = PAD_LEFT + index * slot + (slot - barW) / 2}
			<path
				class="column"
				d={column(x, point.value)}
				fill={colour}
				opacity={active === null || active === index ? 1 : 0.45}
				style:--i={index}
			/>
		{/each}

		{#if showAverage && average > 0}
			<g class="average">
				<line x1={PAD_LEFT} x2={W} y1={y(average)} y2={y(average)} />
				<text
					x={labelLeft ? PAD_LEFT + 4 : W}
					y={y(average) - 4}
					text-anchor={labelLeft ? 'start' : 'end'}>avg {formatShort(average)}</text
				>
			</g>
		{/if}

		{#each labelIndexes as index (index)}
			{#if columns[index]}
				<text
					class="x-label"
					x={PAD_LEFT + index * slot + slot / 2}
					y={H - 6}
					text-anchor={index === 0 ? 'start' : index === columns.length - 1 ? 'end' : 'middle'}
					>{columns[index].label}</text
				>
			{/if}
		{/each}

		<!-- Hit areas: the whole column height, wider than the mark, so small bars are easy to tap. -->
		{#each columns as point, index (point.key)}
			<rect
				class="hit"
				x={PAD_LEFT + index * slot}
				y={PAD_TOP}
				width={slot}
				height={plotH}
				role="presentation"
				onpointerenter={() => (active = index)}
				onpointerdown={() => (active = index)}
				onpointerleave={(event) => {
					if (event.pointerType === 'mouse') active = null;
				}}
			/>
		{/each}
	</svg>

	<table class="visually-hidden">
		<caption>{title}</caption>
		<thead><tr><th scope="col">{headings[0]}</th><th scope="col">{headings[1]}</th></tr></thead>
		<tbody>
			{#each columns as point (point.key)}
				<tr><td>{point.label}</td><td>{format(point.value)}</td></tr>
			{/each}
		</tbody>
	</table>
</figure>

<style>
	.columns {
		margin: 0;
	}

	.readout {
		min-height: 1.4em;
		margin-bottom: var(--space-s);
		font-size: var(--text-small);
		font-variant-numeric: tabular-nums;
		color: var(--colour-text-muted);
	}

	svg {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
		touch-action: pan-y;
	}

	.grid line {
		stroke: var(--colour-hairline);
		stroke-width: 1;
	}

	.grid .baseline {
		stroke: var(--colour-hairline-strong);
	}

	text {
		font-size: 10px;
		fill: var(--colour-text-faint);
		font-variant-numeric: tabular-nums;
	}

	/* If the average's label has to sit over a column, it wears a halo of the card behind it. */
	.average text {
		fill: var(--colour-text-muted);
		stroke: var(--colour-ground);
		stroke-width: 3px;
		stroke-linejoin: round;
		paint-order: stroke;
	}

	/* The columns rise from the baseline, left to right, when the chart comes into view. */
	.column {
		transform: scaleY(0);
		transform-box: fill-box;
		transform-origin: bottom;
		transition:
			transform 700ms var(--spring-soft) calc(var(--i) * 14ms),
			opacity var(--duration-quick) var(--ease-out);
	}

	svg:global(.shown) .column {
		transform: scaleY(1);
	}

	.average line {
		stroke: var(--colour-text-muted);
		stroke-width: 1;
		stroke-dasharray: 3 3;
	}

	.average text {
		fill: var(--colour-text-muted);
	}

	.average {
		opacity: 0;
		transition: opacity 400ms var(--ease-out) 600ms;
	}

	svg:global(.shown) .average {
		opacity: 1;
	}

	@media (prefers-reduced-motion: reduce) {
		.column,
		.average {
			transition: none;
		}
	}

	.hit {
		fill: transparent;
		cursor: pointer;
	}
</style>
