<script lang="ts">
	/**
	 * Your goal on the Money tab, under "Just you", when it has a savings pot or a money kept
	 * tally, or a pot kept from a goal since let go. Nobody else at home sees it, even when the goal itself is shared.
	 */
	import { formatMoneyShort } from '#lib/features/expenses/money.js';
	import CardRow from '#lib/ui/CardRow.svelte';
	import { todayISO } from '#lib/time.js';
	import Daruma from './Daruma.svelte';
	import { eyesOf, type Goal } from './goal.js';
	import { keptOf, potOf } from './helpers.js';
	import PotBar from './PotBar.svelte';

	let { goal }: { goal: Goal } = $props();
	const pot = $derived(potOf(goal, todayISO()));
	const kept = $derived(keptOf(goal));
</script>

{#snippet doll()}<Daruma eyes={eyesOf(goal)} size={42} />{/snippet}

{#if pot || kept !== null}
	<CardRow
		kind="goal-money"
		href={goal.letGo ? `/goal/pot/${goal.id}` : '/goal'}
		title={goal.title}
		icon={goal.letGo ? 'wallet' : undefined}
		front={goal.letGo ? undefined : doll}
		mine="lock"
	>
		{#if pot}
			<span class="detail"
				><span class="figure">{formatMoneyShort(pot.saved)}</span> of {formatMoneyShort(pot.target)} saved</span
			>
			<PotBar part={pot.part} />
		{/if}
		{#if kept !== null}
			<span class="detail"
				>{#if kept}About <span class="figure">{formatMoneyShort(kept)}</span> kept{:else}Money kept
					shows up here{/if}</span
			>
		{/if}
	</CardRow>
{/if}
