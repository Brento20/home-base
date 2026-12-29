<script lang="ts">
	/**
	 * The monthly goal update: how last month went, where they're at, and what's next. Today's
	 * first tile leads here until it's done.
	 */
	import LookBack from '#lib/features/goals/LookBack.svelte';
	import { monthName } from '#lib/features/goals/words.js';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	/** What they told themselves last time. */
	const last = $derived(data.goal.checkIns.find((entry) => entry.note));
</script>

<svelte:head>
	<title>Goal update · home base</title>
</svelte:head>

<PageHeader
	title="Goal update"
	back={{ href: `/goal?year=${data.goal.year}`, name: 'Your goal' }}
	intro={data.goal.title}
/>

<LookBack goal={data.goal} month={data.month} today={data.today} />

{#if last}
	<p class="last">In {monthName(last.month)} you said: {last.note}</p>
{/if}

<style>
	.last {
		margin: var(--space-xl) 0 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}
</style>
