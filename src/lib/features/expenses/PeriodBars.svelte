<script lang="ts">
	/**
	 * The last six weeks, fortnights or months side by side, as Screen Time shows days: the one
	 * showing picked out with its amount above it, a dashed line at the average, and each bar a
	 * link to that period. The average only counts from the first period with any spending, so a
	 * new group isn't averaged down by months before it existed.
	 */
	import { reveal } from '#lib/ui/reveal.js';
	import { formatMoney } from './money.js';
	import type { DateRange, PeriodTotal } from './report.js';

	interface Props {
		history: PeriodTotal[];
		/** The period showing now. */
		current: DateRange;
		hrefFor: (range: DateRange) => string;
		colour?: string;
		/** "week", "fortnight" or "month". */
		unit: string;
	}

	let { history, current, hrefFor, colour = 'var(--chart-1)', unit }: Props = $props();

	const counted = $derived(
		history.slice(
			Math.max(
				0,
				history.findIndex((entry) => entry.cents > 0)
			)
		)
	);
	const average = $derived(
		counted.some((entry) => entry.cents > 0)
			? Math.round(counted.reduce((sum, entry) => sum + entry.cents, 0) / counted.length)
			: 0
	);
	const max = $derived(Math.max(1, average, ...history.map((entry) => entry.cents)));
	const height = (cents: number) => `${(cents / max) * 100}%`;
</script>

<div class="period-bars" use:reveal>
	<div class="plot" style:--bar-colour={colour}>
		{#if average > 0}
			<div class="average" style:--level={average / max} aria-hidden="true">
				<span>avg</span>
			</div>
		{/if}
		<ol class="bars">
			{#each history as entry, index (entry.range.from)}
				{@const isCurrent = entry.range.from === current.from}
				<li class:current={isCurrent}>
					<a
						href={hrefFor(entry.range)}
						data-sveltekit-reset="false"
						aria-current={isCurrent ? 'true' : undefined}
						aria-label="{unit} of {entry.label}: {formatMoney(entry.cents)}"
					>
						<span class="track">
							<span class="fill" style:height={height(entry.cents)} style:--i={index}></span>
						</span>
						<span class="label">{entry.label}</span>
					</a>
				</li>
			{/each}
		</ol>
	</div>
	{#if average > 0}
		<p class="average-note">Average {formatMoney(average)} a {unit}</p>
	{/if}
</div>

<style>
	.plot {
		position: relative;
	}

	.bars {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		gap: 10px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.bars a {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		color: inherit;
		text-decoration: none;
		-webkit-tap-highlight-color: transparent;
	}

	.track {
		display: flex;
		align-items: flex-end;
		width: 100%;
		height: 96px;
	}

	.fill {
		display: block;
		width: 100%;
		min-height: 3px;
		border-radius: 6px;
		background: var(--bar-colour);
		opacity: 0.32;
		transform-origin: bottom;
	}

	.current .fill {
		opacity: 1;
	}

	.label {
		height: 14px;
		font-size: var(--text-micro);
		line-height: 14px;
		color: var(--colour-text-faint);
		white-space: nowrap;
	}

	.current .label {
		color: var(--colour-text);
		font-weight: var(--weight-strong);
	}

	/* The average: a dashed rule across the bars, labelled at the right, as in Screen Time. */
	.average {
		position: absolute;
		right: 0;
		/* Measured up the bars' 96px, above the labels (14px and an 8px gap). */
		bottom: calc(22px + 96px * var(--level));
		left: 0;
		border-top: 1px dashed var(--colour-text-faint);
		pointer-events: none;
	}

	.average span {
		position: absolute;
		right: 0;
		bottom: 2px;
		font-size: var(--text-micro);
		color: var(--colour-text-faint);
	}

	.average-note {
		margin-top: 10px;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	/* Grows in when it scrolls into view (reveal.ts), one bar after another. */
	:global(.period-bars:not(.shown)) .fill {
		transform: scaleY(0);
	}

	:global(.period-bars.shown) .fill {
		transform: scaleY(1);
		transition: transform 0.6s var(--ease-out) calc(var(--i) * 50ms);
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.period-bars) .fill {
			transform: none !important;
			transition: none !important;
		}
	}
</style>
