<script lang="ts">
	import WorkoutEditor from '#lib/features/hevy/WorkoutEditor.svelte';
	import type { Workout } from '#lib/features/hevy/workout.js';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const workout = $derived<Workout | null>(
		form && 'kept' in form ? (form.kept as Workout | null) : data.session.workout
	);
</script>

<svelte:head>
	<title>{data.session.title} · home base</title>
</svelte:head>

<PageHeader title={data.session.title} back={{ href: '/training/plan', name: 'Plan' }} />

{#key form}
	<WorkoutEditor
		catalog={data.catalog}
		{workout}
		due={null}
		action="?/save"
		submitLabel={data.running ? 'Save · update Hevy' : 'Save'}
		error={form?.error}
	/>
{/key}
