<script lang="ts">
	/**
	 * Your body on Training, the way "My spending" sits on Money: a card only you see, with your
	 * latest weight, how it's moved, and its line. Before anything's logged, it offers to start.
	 */
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Sparkline from './Sparkline.svelte';

	interface Props {
		weight: { value: number; change: number | null } | null;
		trend: { date: string; value: number }[];
	}

	let { weight, trend }: Props = $props();
</script>

<a class="body-card" href="/training/body">
	<GlassSurface radius={24} squish />
	<span class="body">
		<span class="badge" aria-hidden="true"><Icon name="activity" size={20} /></span>
		<span class="text">
			<span class="name">Body</span>
			<span class="detail">
				{#if weight}
					<span class="figure">{weight.value} kg</span>
					{#if weight.change}
						<span class="change">{weight.change > 0 ? '+' : '−'}{Math.abs(weight.change)} kg</span>
					{/if}
				{:else}
					Track weight and measurements
				{/if}
			</span>
		</span>
		{#if trend.length > 1}
			<span class="trend"><Sparkline values={trend} unit="kg" label="Weight" /></span>
		{:else}
			<span class="private"><Icon name="lock" size={14} /> Just you</span>
		{/if}
		<Icon name="chevron" size={18} />
	</span>
</a>

<style>
	.body-card {
		position: relative;
		display: block;
		border-radius: var(--radius-tile);
		color: inherit;
		text-decoration: none;
		-webkit-tap-highlight-color: transparent;
	}

	.body {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 84px;
		padding: 16px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.badge {
		display: grid;
		flex: none;
		place-items: center;
		width: 42px;
		height: 42px;
		border-radius: 50%;
		background: var(--colour-accent-soft);
		color: var(--colour-accent);
	}

	.text {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.name {
		font-weight: var(--weight-strong);
	}

	.detail {
		display: flex;
		align-items: baseline;
		gap: 8px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.figure {
		color: var(--colour-text);
		font-variant-numeric: tabular-nums;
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

	.private {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: var(--text-micro);
		font-weight: var(--weight-strong);
		color: var(--colour-text-faint);
		white-space: nowrap;
	}

	.body > :global(.icon) {
		color: var(--colour-text-faint);
	}
</style>
