<script lang="ts">
	/**
	 * Your body on Training, the way "My spending" sits on Money: a card only you see, with your
	 * latest weight, how it's moved, and its line. Before anything's logged, it offers to start.
	 */
	import CardRow from '#lib/ui/CardRow.svelte';
	import Sparkline from './Sparkline.svelte';

	interface Props {
		weight: { value: number; change: number | null } | null;
		trend: { date: string; value: number }[];
	}

	let { weight, trend }: Props = $props();
</script>

{#snippet chart()}
	<span class="trend"><Sparkline values={trend} unit="kg" label="Weight" /></span>
{/snippet}

<CardRow
	kind="body-card"
	href="/training/body"
	title="Body"
	icon="activity"
	end={trend.length > 1 ? chart : undefined}
	mine={trend.length > 1 ? undefined : 'words'}
>
	<span class="detail weight">
		{#if weight}
			<span class="figure">{weight.value} kg</span>
			{#if weight.change}
				<span class="change">{weight.change > 0 ? '+' : '−'}{Math.abs(weight.change)} kg</span>
			{/if}
		{:else}
			Track weight and measurements
		{/if}
	</span>
</CardRow>

<style>
	.weight {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	.change {
		font-size: var(--text-caption);
		font-variant-numeric: tabular-nums;
	}

	.trend {
		display: block;
		flex: none;
		width: 72px;
		height: 30px;
	}
</style>
