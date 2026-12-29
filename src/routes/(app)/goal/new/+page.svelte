<script lang="ts">
	/** Setting a goal for the year, one question at a time (GoalForm). */
	import { EMPTY_GOAL } from '#lib/features/goals/form.js';
	import GoalForm from '#lib/features/goals/GoalForm.svelte';
	import AssistBox from '#lib/ui/AssistBox.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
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
	stopBy={data.stopBy}
	errors={form && 'errors' in form ? form.errors : undefined}
	message={form && 'message' in form ? form.message : null}
	draft={form && 'draft' in form ? form.draft : null}
	assist={data.ai ? helper : undefined}
/>

{#snippet helper()}
	<AssistBox
		action="?/describe"
		target=".goal-form"
		label="Not sure how to put it? Say it roughly, and get a goal, one small step and a first stop."
		placeholder="Get fitter, but I’ve got a toddler"
		submitLabel="Help me shape it"
		busyLabel="Finding the small version…"
		filledNote="Filled in here and on the next few questions."
		outcome={form && 'assist' in form ? form.assist : null}
		focusOnFail="#goal-title"
	/>
{/snippet}
