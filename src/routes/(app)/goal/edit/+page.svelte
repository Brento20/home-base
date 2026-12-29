<script lang="ts">
	/** Changing a goal: the same answers as setting it, on one page. */
	import GoalForm from '#lib/features/goals/GoalForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const HEADINGS = {
		reminder: 'When will you do it?',
		parts: 'Break it down',
		money: 'Savings',
		stop: 'Where to first?',
		why: 'Why it matters'
	};
</script>

<svelte:head>
	<title>Change your goal · home base</title>
</svelte:head>

<GoalForm
	heading={data.opens ? HEADINGS[data.opens] : 'Change your goal'}
	back={{ href: `/goal?year=${data.goal.year}`, name: 'Your goal' }}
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
