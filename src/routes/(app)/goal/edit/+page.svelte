<script lang="ts">
	/** Changing a goal: the same answers as setting it, on one page. */
	import GoalForm from '#lib/features/goals/GoalForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Change your goal · home base</title>
</svelte:head>

<GoalForm
	heading="Change your goal"
	back={{ href: '/goal', name: 'Your goal' }}
	action="?/save"
	submitLabel="Save"
	goalId={data.goal.id}
	opens={data.opens}
	values={data.goal}
	year={data.goal.year}
	startsOn={data.from}
	stopBy={data.stopBy}
	errors={form && 'errors' in form ? form.errors : undefined}
/>
