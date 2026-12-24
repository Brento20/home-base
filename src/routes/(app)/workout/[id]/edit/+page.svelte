<script lang="ts">
	import WorkoutEditor from '#lib/features/hevy/WorkoutEditor.svelte';
	import type { Workout } from '#lib/features/hevy/workout.js';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const workout = $derived<Workout | null>(
		form && 'kept' in form ? (form.kept as Workout | null) : data.task.workout
	);
</script>

<svelte:head>
	<title>Edit workout · home base</title>
</svelte:head>

<PageHeader title="Edit workout" back={{ href: `/workout/${data.task.id}`, name: 'Workout' }} />

{#key form}
	<WorkoutEditor
		catalog={data.catalog}
		{workout}
		due={form?.due ?? data.due}
		dueDate={form?.dueDate ?? data.dueDate}
		action="?/save"
		submitLabel="Save"
		error={form?.error}
	/>
{/key}
