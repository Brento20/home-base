<script lang="ts">
	/**
	 * Your goal on the Money tab, under "Just you", when it has a savings pot or a money kept
	 * tally, or a pot kept from a goal since let go. Nobody else at home sees it, even when the goal itself is shared.
	 */
	import { formatMoneyShort } from '#lib/features/expenses/money.js';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { todayISO } from '#lib/time.js';
	import Daruma from './Daruma.svelte';
	import { eyesOf, type Goal } from './goal.js';
	import { keptOf, potOf } from './helpers.js';
	import PotBar from './PotBar.svelte';

	let { goal }: { goal: Goal } = $props();
	const pot = $derived(potOf(goal, todayISO()));
	const kept = $derived(keptOf(goal));
</script>

{#if pot || kept !== null}
	<a class="goal-money" href={goal.letGo ? `/goal/pot/${goal.id}` : '/goal'}>
		<GlassSurface radius={24} squish />
		<span class="body">
			{#if goal.letGo}
				<span class="badge" aria-hidden="true"><Icon name="wallet" size={20} /></span>
			{:else}
				<Daruma eyes={eyesOf(goal)} size={42} />
			{/if}
			<span class="text">
				<span class="name">{goal.title}</span>
				{#if pot}
					<span class="detail"
						><span class="figure">{formatMoneyShort(pot.saved)}</span> of {formatMoneyShort(
							pot.target
						)} saved</span
					>
					<PotBar part={pot.part} />
				{/if}
				{#if kept !== null}
					<span class="detail"
						>{#if kept}About <span class="figure">{formatMoneyShort(kept)}</span> kept{:else}Money
							kept shows up here{/if}</span
					>
				{/if}
			</span>
			<Icon name="lock" size={14} />
			<Icon name="chevron" size={18} />
		</span>
	</a>
{/if}

<style>
	.goal-money {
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
		gap: 6px;
		min-width: 0;
	}

	.name {
		font-weight: var(--weight-strong);
		overflow-wrap: anywhere;
	}

	.detail {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.figure {
		color: var(--colour-text);
		font-variant-numeric: tabular-nums;
	}

	.body > :global(.icon) {
		color: var(--colour-text-faint);
	}
</style>
