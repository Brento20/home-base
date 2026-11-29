<script lang="ts">
	/**
	 * The last six weeks, fortnights or months side by side, this one picked out: the quickest way
	 * to see whether spending is up or down. Each bar is a link to that period.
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
		/** "week", "fortnight" or "month", for screen readers. */
		unit: string;
	}

	let { history, current, hrefFor, colour = 'var(--chart-1)', unit }: Props = $props();

	const max = $derived(Math.max(1, ...history.map((entry) => entry.cents)));
	const average = $derived(
		Math.round(history.reduce((sum, entry) => sum + entry.cents, 0) / Math.max(history.length, 1))
	);
	/** "$1.2k" under a bar: short enough for six side by side. */
	function short(cents: number) {
		const dollars = cents / 100;
		if (dollars >= 10_000) return `$${Math.round(dollars / 1000)}k`;
		if (dollars >= 1000) return `$${(dollars / 1000).toFixed(1).replace(/\.0$/, '')}k`;
		return `$${Math.round(dollars)}`;
	}
</script>

<div class="period-bars" use:reveal>
	<ol class="bars" style:--bar-colour={colour}>
		{#each history as entry, index (entry.range.from)}
			{@const isCurrent = entry.range.from === current.from}
			<li class:current={isCurrent}>
				<a
					href={hrefFor(entry.range)}
					data-sveltekit-noscroll
					aria-current={isCurrent ? 'true' : undefined}
					aria-label="{unit} of {entry.label}: {formatMoney(entry.cents)}"
				>
					<span class="value">{short(entry.cents)}</span>
					<span class="track">
						<span
							class="fill"
							style:height="{Math.max(2, (entry.cents / max) * 100)}%"
							style:--i={index}
						></span>
					</span>
					<span class="label">{entry.label}</span>
				</a>
			</li>
		{/each}
	</ol>
	<p class="average">{formatMoney(average)} a {unit} on average</p>
</div>

<style>
	.bars {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.bars a {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		color: inherit;
		text-decoration: none;
		-webkit-tap-highlight-color: transparent;
	}

	.value,
	.label {
		font-size: var(--text-micro);
		color: var(--colour-text-faint);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.current .value,
	.current .label {
		color: var(--colour-text);
		font-weight: var(--weight-strong);
	}

	.track {
		display: flex;
		align-items: flex-end;
		width: 100%;
		height: 112px;
		border-radius: 10px;
		background: var(--colour-fill);
		overflow: hidden;
	}

	.fill {
		display: block;
		width: 100%;
		border-radius: 10px 10px 4px 4px;
		background: var(--bar-colour);
		opacity: 0.4;
		transform-origin: bottom;
	}

	.current .fill {
		opacity: 1;
	}

	/* Grows in when it scrolls into view (reveal.ts), one bar after another. */
	:global(.period-bars:not(.shown)) .fill {
		transform: scaleY(0);
	}

	:global(.period-bars.shown) .fill {
		transform: scaleY(1);
		transition: transform 0.6s var(--ease-out) calc(var(--i) * 50ms);
	}

	.average {
		margin-top: 12px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.period-bars) .fill {
			transform: none !important;
			transition: none !important;
		}
	}
</style>
