<script lang="ts">
	/**
	 * Where the money went, as an iOS grouped list: one bar split by category across the top (as
	 * iPhone Storage shows what's using space), then a row per category with its amount, its
	 * share, and how it moved against the period before, said in words ("$40.00 more than last
	 * week"). Tapping a row shows just that category's spending; tapping it again shows them all.
	 */
	import Icon from '#lib/ui/Icon.svelte';
	import { formatMoney } from './money.js';
	import type { CategoryTotal } from './report.js';

	interface Props {
		categories: CategoryTotal[];
		/** How much each moved against the period before (cents, by key). */
		changes: Record<string, number>;
		/** That period, in a sentence: "last week", "this time in October". */
		against: string;
		selected: string | null;
		hrefFor: (key: string | null) => string;
	}

	let { categories, changes, against, selected, hrefFor }: Props = $props();

	const percent = (share: number) => {
		const value = share * 100;
		return value > 0 && value < 1 ? '<1%' : `${Math.round(value)}%`;
	};

	/** "$40.00 more than last week", "Same as last week", "None by this time in October". */
	function moved(category: CategoryTotal) {
		const change = changes[category.key] ?? 0;
		const before = category.cents - change;
		if (change === 0) return `Same as ${against}`;
		if (before <= 0) return `None ${against.startsWith('this time') ? 'by' : 'in'} ${against}`;
		return `${formatMoney(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than ${against}`;
	}
</script>

<div class="category-list">
	<div class="split" role="img" aria-label="Spending split by category">
		{#each categories as category (category.key)}
			<span
				class="part"
				class:dim={selected !== null && selected !== category.key}
				style:flex-grow={category.cents}
				style:background={category.colour}
			></span>
		{/each}
	</div>

	<ul class="grouped">
		{#each categories as category (category.key)}
			{@const isSelected = selected === category.key}
			<li>
				<a
					class="grouped-row"
					class:selected={isSelected}
					href={hrefFor(isSelected ? null : category.key)}
					data-sveltekit-reset="false"
					aria-current={isSelected ? 'true' : undefined}
				>
					<span class="swatch" style:background={category.colour} aria-hidden="true"></span>
					<span class="grouped-label"
						>{category.label}<span class="grouped-sub"
							>{percent(category.share)} · {moved(category)}</span
						></span
					>
					<span class="amount">{formatMoney(category.cents)}</span>
					<span class="grouped-chevron" aria-hidden="true"
						><Icon name={isSelected ? 'close' : 'chevron'} size={16} /></span
					>
				</a>
			</li>
		{/each}
	</ul>
</div>

<style>
	.split {
		display: flex;
		gap: 2px;
		height: 10px;
		margin-bottom: 14px;
		overflow: hidden;
		border-radius: 5px;
	}

	.part {
		min-width: 3px;
		transition: opacity var(--duration-release) var(--ease-out);
	}

	.part.dim {
		opacity: 0.25;
	}

	.swatch {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}

	.amount {
		flex: none;
		font-variant-numeric: tabular-nums;
	}

	.grouped-row.selected {
		background: var(--colour-press);
	}
</style>
