<script lang="ts">
	/**
	 * A value over time as one line, optionally over a quieter dashed one to compare against:
	 * the chart Money's spending pace uses, shared so a bodyweight or a lift's best reads the
	 * same way. Drag across it (or hover) to read any point; the line draws itself in when it
	 * comes into view. Both lines are named in the legend when there are two, so colour is
	 * never the only clue. A hidden table gives screen readers the numbers.
	 */
	import { reveal } from '#lib/ui/reveal.js';
	import { niceRange, niceTop, type LinePoint } from './scale.js';

	interface Props {
		points: LinePoint[];
		/** The line it's measured against (same `x` scale). */
		before?: LinePoint[];
		colour?: string;
		/** For screen readers ("Weight since October"). */
		title: string;
		format: (value: number) => string;
		formatShort?: (value: number) => string;
		/** The line above the chart: for the point being read, or (null) the latest. */
		summary: (point: LinePoint | null, compared: LinePoint | null) => string;
		/** Names for the two lines, when there are two. */
		legend?: [string, string];
		/** Steps, not slopes (a running total only changes when something happens). */
		step?: boolean;
		/** Start the axis at zero (totals). Otherwise it hugs the values (a bodyweight). */
		zero?: boolean;
		/** With `zero` off: the narrowest range, so a steady line stays steady. */
		minSpan?: number;
		/** Under the chart: what x the first, middle and last ticks say. */
		xLabel?: (x: number) => string;
		/** The axis top when there's nothing yet (with `zero`). */
		emptyTop?: number;
		/** The table's headings. */
		headings?: [string, string, string?];
		/** The x axis's span, when it should run past the points (a month only just begun). */
		xDomain?: [number, number];
	}

	let {
		points,
		before = [],
		colour = 'var(--chart-1)',
		title,
		format,
		formatShort = format,
		summary,
		legend,
		step = false,
		zero = false,
		minSpan = 1,
		xLabel,
		emptyTop = 1,
		headings = ['When', 'Value'],
		xDomain
	}: Props = $props();

	// Unique per chart, so two on screen at once (mid page-change) don't share a gradient.
	const uid = $props.id();
	const fillId = `line-fill-${uid}`;

	const W = 340;
	const H = 170;
	const PAD_TOP = 10;
	const PAD_BOTTOM = 22;
	const PAD_LEFT = 44;
	const PAD_RIGHT = 6;
	const plotW = W - PAD_LEFT - PAD_RIGHT;
	const plotH = H - PAD_TOP - PAD_BOTTOM;

	const xOf = (point: LinePoint, index: number) => point.x ?? index;
	const xs = $derived([...points.map(xOf), ...before.map(xOf)]);
	const xMin = $derived(xDomain?.[0] ?? Math.min(...xs));
	const xMax = $derived(xDomain?.[1] ?? Math.max(...xs, xMin + 1));

	const range = $derived.by(() => {
		const values = [...points, ...before].map((point) => point.value);
		if (zero) {
			const top = niceTop(Math.max(...values, 0), emptyTop);
			return { low: 0, high: top, step: top / 2 };
		}
		return niceRange(values, minSpan);
	});
	const ticks = $derived.by(() => {
		const list: number[] = [];
		for (let tick = range.low + range.step; tick <= range.high + 1e-9; tick += range.step)
			list.push(Math.round(tick * 1000) / 1000);
		return list;
	});

	const x = (value: number) => PAD_LEFT + ((value - xMin) / (xMax - xMin)) * plotW;
	const y = (value: number) =>
		PAD_TOP + plotH - ((value - range.low) / (range.high - range.low || 1)) * plotH;

	function path(line: LinePoint[]) {
		if (!line.length) return '';
		let d = `M${x(xOf(line[0], 0))} ${y(line[0].value)}`;
		for (let i = 1; i < line.length; i++)
			d += step
				? `H${x(xOf(line[i], i))}V${y(line[i].value)}`
				: `L${x(xOf(line[i], i))} ${y(line[i].value)}`;
		return d;
	}

	const nowPath = $derived(path(points));
	const beforePath = $derived(path(before));
	const nowArea = $derived(
		points.length ? `${nowPath}V${PAD_TOP + plotH}H${x(xOf(points[0], 0))}Z` : ''
	);

	// The point being read: dragged to, or the latest.
	let active = $state<number | null>(null);
	const nearest = (line: LinePoint[], at: number) => {
		let best = -1;
		line.forEach((point, index) => {
			if (best < 0 || Math.abs(xOf(point, index) - at) < Math.abs(xOf(line[best], best) - at))
				best = index;
		});
		return best;
	};
	const shownX = $derived(
		active ?? (points.length ? xOf(points.at(-1)!, points.length - 1) : xMax)
	);
	const nowIndex = $derived(points.length ? nearest(points, shownX) : -1);
	const beforeIndex = $derived(before.length ? nearest(before, shownX) : -1);
	const nowPoint = $derived(nowIndex >= 0 ? points[nowIndex] : null);
	// Read past the end of the line (the rest of this month): no dot on it there.
	const beyond = $derived(
		active !== null && points.length > 0 && active > xOf(points.at(-1)!, points.length - 1) + 0.5
	);
	const beforePoint = $derived(beforeIndex >= 0 ? before[beforeIndex] : null);
	const said = $derived(summary(active === null ? null : nowPoint, beforePoint));

	function read(event: PointerEvent) {
		const box = (event.currentTarget as SVGElement).getBoundingClientRect();
		const px = ((event.clientX - box.left) / box.width) * W;
		const at = xMin + ((px - PAD_LEFT) / plotW) * (xMax - xMin);
		active = Math.max(xMin, Math.min(xMax, at));
	}

	const labelXs = $derived([xMin, (xMin + xMax) / 2, xMax]);
	const defaultLabel = (at: number) =>
		points[nearest(points, at)]?.label ?? before[nearest(before, at)]?.label ?? '';
</script>

<figure class="line-chart">
	<p class="readout" aria-live="polite">{said}</p>
	<svg
		viewBox="0 0 {W} {H}"
		role="img"
		aria-label={title}
		use:reveal
		onpointermove={read}
		onpointerdown={read}
		onpointerleave={(event) => {
			if (event.pointerType === 'mouse') active = null;
		}}
	>
		<defs>
			<linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
				<stop offset="0" stop-color={colour} stop-opacity="0.22" />
				<stop offset="1" stop-color={colour} stop-opacity="0" />
			</linearGradient>
		</defs>

		<g class="grid">
			{#each ticks as tick (tick)}
				<line x1={PAD_LEFT} x2={W - PAD_RIGHT} y1={y(tick)} y2={y(tick)} />
				<text x={PAD_LEFT - 6} y={y(tick) + 3.5} text-anchor="end">{formatShort(tick)}</text>
			{/each}
			<line
				class="baseline"
				x1={PAD_LEFT}
				x2={W - PAD_RIGHT}
				y1={PAD_TOP + plotH}
				y2={PAD_TOP + plotH}
			/>
			{#if !zero}
				<text x={PAD_LEFT - 6} y={PAD_TOP + plotH + 3.5} text-anchor="end"
					>{formatShort(range.low)}</text
				>
			{/if}
		</g>

		{#if before.length}
			<path class="line before" d={beforePath} pathLength="1" />
		{/if}
		{#if points.length}
			<path class="area" d={nowArea} fill="url(#{fillId})" />
			<path class="line now" d={nowPath} pathLength="1" stroke={colour} />
		{/if}

		<!-- The point being read: a crosshair, and a dot on each line. -->
		<line
			class="cross"
			x1={x(shownX)}
			x2={x(shownX)}
			y1={PAD_TOP}
			y2={PAD_TOP + plotH}
			opacity={active === null ? 0 : 1}
		/>
		{#if beforePoint}
			<circle
				class="dot before-dot"
				cx={x(xOf(beforePoint, beforeIndex))}
				cy={y(beforePoint.value)}
				r="4"
			/>
		{/if}
		{#if nowPoint && !beyond}
			<circle
				class="dot"
				cx={x(xOf(nowPoint, nowIndex))}
				cy={y(nowPoint.value)}
				r="4.5"
				fill={colour}
			/>
		{/if}

		{#each labelXs as at, index (index)}
			<text
				class="x-label"
				x={x(at)}
				y={H - 6}
				text-anchor={index === 0 ? 'start' : index === 2 ? 'end' : 'middle'}
				>{xLabel ? xLabel(at) : defaultLabel(at)}</text
			>
		{/each}
	</svg>

	<table class="visually-hidden">
		<caption>{title}</caption>
		<thead>
			<tr>
				<th scope="col">{headings[0]}</th><th scope="col">{headings[1]}</th>
				{#if before.length && headings[2]}<th scope="col">{headings[2]}</th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each points as point, index (point.key)}
				<tr>
					<td>{point.label}</td><td>{format(point.value)}</td>
					{#if before.length && headings[2]}<td
							>{before[index] ? format(before[index].value) : '—'}</td
						>{/if}
				</tr>
			{/each}
		</tbody>
	</table>

	{#if legend && before.length}
		<figcaption class="legend">
			<span><span class="key solid" style:background={colour}></span>{legend[0]}</span>
			<span><span class="key dashed"></span>{legend[1]}</span>
		</figcaption>
	{/if}
</figure>

<style>
	.line-chart {
		margin: 0;
	}

	.readout {
		min-height: 2.6em;
		margin: 0 0 6px 4px;
		font-size: var(--text-small);
		font-variant-numeric: tabular-nums;
		color: var(--colour-text-muted);
	}

	svg {
		display: block;
		width: 100%;
		overflow: visible;
		touch-action: pan-y;
		cursor: crosshair;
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

	.line {
		fill: none;
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
		/* Drawn in when it comes into view. */
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		transition: stroke-dashoffset 1100ms var(--ease-out);
	}

	/* The line it's measured against: quieter, and dashed once it's drawn. */
	.before {
		stroke: var(--colour-text-faint);
	}

	svg:global(.shown) .line {
		stroke-dashoffset: 0;
	}

	svg:global(.shown) .before {
		stroke-dasharray: 0.012 0.008;
		transition: none;
	}

	.area {
		opacity: 0;
		transition: opacity 600ms var(--ease-out) 500ms;
	}

	svg:global(.shown) .area {
		opacity: 1;
	}

	.cross {
		stroke: var(--colour-hairline-strong);
		stroke-width: 1;
		transition: opacity var(--duration-quick) var(--ease-out);
	}

	.dot {
		stroke: var(--colour-ground);
		stroke-width: 2;
	}

	.before-dot {
		fill: var(--colour-text-muted);
	}

	.legend {
		display: flex;
		justify-content: center;
		gap: var(--space-l);
		margin-top: 10px;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.legend > span {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.key {
		width: 16px;
		height: 2px;
		border-radius: 1px;
	}

	.key.dashed {
		background: repeating-linear-gradient(
			90deg,
			var(--colour-text-faint) 0 4px,
			transparent 4px 7px
		);
	}

	@media (prefers-reduced-motion: reduce) {
		.line,
		.area {
			transition: none;
		}
	}
</style>
