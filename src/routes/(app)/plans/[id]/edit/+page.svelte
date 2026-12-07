<script lang="ts">
	import { pick } from '#lib/copy/pick.js';
	import { HEADINGS } from '#lib/copy/voice.js';
	import PlanForm from '#lib/features/plans/PlanForm.svelte';
	import ConfirmDelete from '#lib/ui/ConfirmDelete.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// A fresh way of asking each visit (src/lib/copy/voice.ts).
	const heading = pick(HEADINGS.editPlan);
</script>

<svelte:head>
	<title>{data.plan.title} · home base</title>
</svelte:head>

<PageHeader title={heading}>
	{#snippet lead()}
		<a class="button-quiet" href="/plans/{data.plan.id}"><Icon name="back" size={18} /> Plan</a>
	{/snippet}
</PageHeader>

{#if data.plan.calendar}
	<p class="calendar-note">
		{data.plan.calendar.homeBase
			? 'It’s in the home base calendar'
			: `It’s in ${data.plan.calendar.name}`}, so saving changes it in Calendar too.
	</p>
{/if}

<PlanForm
	values={form?.values ?? data.values}
	errors={form?.errors}
	action="?/save"
	submitLabel="Save"
/>

<ConfirmDelete
	action="?/delete"
	label="Delete plan"
	confirmLabel={data.plan.calendar ? 'Tap again: it goes from Calendar too' : undefined}
/>

<style>
	.calendar-note {
		margin: 0 0 var(--space-l);
		color: var(--colour-text-muted);
	}
</style>
