<script lang="ts">
	/**
	 * Your own spending on the Money tab: a group of one that only you can see. Before it exists
	 * the card offers it; /money/personal makes it the first time.
	 */
	import CardRow from '#lib/ui/CardRow.svelte';
	import { formatMoney } from './money.js';

	interface Props {
		personal: { id: string; monthCents: number } | null;
	}

	let { personal }: Props = $props();
</script>

<CardRow
	kind="personal-card"
	href={personal ? `/money/${personal.id}` : '/money/personal'}
	title="My spending"
	icon="wallet"
	mine="words"
>
	<span class="detail">
		{#if personal}
			<span class="figure">{formatMoney(personal.monthCents)}</span> this month
		{:else}
			Keep track of what you spend
		{/if}
	</span>
</CardRow>
