<script lang="ts">
	import WorkoutEditor from '#lib/features/hevy/WorkoutEditor.svelte';
	import type { Workout } from '#lib/features/hevy/workout.js';
	import Icon from '#lib/ui/Icon.svelte';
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

<PageHeader title={data.session.title}>
	{#snippet lead()}
		<a class="button-quiet" href="/training/plan"><Icon name="back" size={18} /> Plan</a>
	{/snippet}
</PageHeader>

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
