<script lang="ts">
	import { pick } from '#lib/copy/pick.js';
	import { HEADINGS } from '#lib/copy/voice.js';
	import PlanForm from '#lib/features/plans/PlanForm.svelte';
	import { listNames } from '#lib/features/plans/plan-guests.js';
	import ConfirmDelete from '#lib/ui/ConfirmDelete.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// A fresh way of asking each visit (src/lib/copy/voice.ts).
	const heading = pick(HEADINGS.editPlan);
	const editingSurprise = $derived(Boolean(data.plan.surprise?.mine && data.plan.surprise.hidden));
	const surpriseFor = $derived(
		listNames(
			data.household.members
				.filter((person) => person.id !== data.me.id)
				.map((person) => person.displayName)
		)
	);
</script>

<svelte:head>
	<title>{data.plan.title} · home base</title>
</svelte:head>

<PageHeader title={heading}>
	{#snippet lead()}
		<a class="button-quiet" href="/plans/{data.plan.id}"><Icon name="back" size={18} /> Plan</a>
	{/snippet}
</PageHeader>

<PlanForm
	values={form?.values ?? data.values}
	errors={form?.errors}
	action="?/save"
	submitLabel="Save"
	photo={data.plan.photoUrl ?? null}
	canSurprise={editingSurprise}
	{editingSurprise}
	{surpriseFor}
	lookUp={data.lookUp}
	planId={data.plan.id}
/>

<ConfirmDelete action="?/delete" label="Delete plan" />
