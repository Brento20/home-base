<script lang="ts">
	/** Setting a goal for the year, one question at a time (GoalForm). */
	import { EMPTY_GOAL } from '#lib/features/goals/form.js';
	import GoalForm from '#lib/features/goals/GoalForm.svelte';
	import Support from '#lib/features/goals/Support.svelte';
	import AssistBox from '#lib/ui/AssistBox.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const care = $derived(Boolean(form && 'care' in form && form.care));
</script>

<svelte:head>
	<title>Your {data.year} goal · home base</title>
</svelte:head>

<GoalForm
	guided
	heading="Your {data.year} goal"
	back={{ href: '/goal', name: 'Your goal' }}
	action="?/create"
	submitLabel="Paint the first eye"
	values={EMPTY_GOAL}
	year={data.year}
	startsOn={data.startsOn}
	stopBy={data.stopBy}
	errors={form && 'errors' in form ? form.errors : undefined}
	message={form && 'message' in form ? form.message : null}
	draft={form && 'draft' in form ? form.draft : null}
	assist={data.ai ? helper : undefined}
/>

{#snippet helper()}
	{#if care}<Support theme="mind" heavy />{/if}
	<AssistBox
		action="?/describe"
		target=".goal-form"
		label="Not sure how to put it? Say it roughly, and get a goal, one small step and anything that could help."
		placeholder="Save $5,000 but I love going out"
		submitLabel="Help me shape it"
		busyLabel="Finding the small version…"
		filledNote="Filled in here and on the next few questions."
		outcome={form && 'assist' in form ? form.assist : null}
		failedNote={care ? 'The goal’s here whenever you want it.' : undefined}
		focusOnFail="#goal-title"
	/>
{/snippet}
