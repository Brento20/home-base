<script lang="ts">
	/**
	 * Your own spending on the Money tab: a group of one that only you can see. Before it exists
	 * the card offers it; /money/personal makes it the first time.
	 */
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { formatMoney } from './money.js';

	interface Props {
		personal: { id: string; monthCents: number } | null;
	}

	let { personal }: Props = $props();
</script>

<a class="personal-card" href={personal ? `/money/${personal.id}` : '/money/personal'}>
	<GlassSurface radius={24} squish />
	<span class="body">
		<span class="badge" aria-hidden="true"><Icon name="wallet" size={20} /></span>
		<span class="text">
			<span class="name">My spending</span>
			<span class="detail">
				{#if personal}
					<span class="figure">{formatMoney(personal.monthCents)}</span> this month
				{:else}
					Keep track of what you spend
				{/if}
			</span>
		</span>
		<span class="private"><Icon name="lock" size={14} /> Just you</span>
		<Icon name="chevron" size={18} />
	</span>
</a>

<style>
	.personal-card {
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
		padding: 16px 16px 16px 16px;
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
		font-size: var(--text-body);
		font-weight: var(--weight-strong);
	}

	.detail {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.figure {
		color: var(--colour-text);
		font-variant-numeric: tabular-nums;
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
