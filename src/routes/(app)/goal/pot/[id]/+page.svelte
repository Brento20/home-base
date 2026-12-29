<script lang="ts">
	/**
	 * A savings pot kept after its goal was let go: the money and the list of
	 * what it was for, with nothing else left of the goal but its name. Yours alone, as it always was.
	 */
	import { formatMoneyShort } from '#lib/features/expenses/money.js';
	import GoalMoney from '#lib/features/goals/GoalMoney.svelte';
	import ConfirmDelete from '#lib/ui/ConfirmDelete.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.pot.title} · home base</title>
</svelte:head>

<PageHeader title={data.pot.title} back={{ href: '/money', name: 'Money' }} />
<GoalMoney goal={data.pot} today={data.today} problem={form?.savings} />
{#if data.pot.gear?.length}
	<section aria-labelledby="gear-heading">
		<h2 id="gear-heading" class="section-label section-heading">What it was for</h2>
		<ul class="grouped">
			{#each data.pot.gear as need, index (index)}
				<li class="grouped-row">
					<span class="grouped-label">{need.name}</span>
					<span class="grouped-value"
						>{need.got ? 'Got it' : need.cents ? `About ${formatMoneyShort(need.cents)}` : ''}</span
					>
				</li>
			{/each}
		</ul>
	</section>
{/if}
<ConfirmDelete action="?/delete" label="Delete this pot" confirmLabel="Tap again to delete it" />

<style>
	section {
		margin-top: var(--space-xl);
	}
</style>
