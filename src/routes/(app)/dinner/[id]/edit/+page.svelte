<script lang="ts">
	import { pick } from '#lib/copy/pick.js';
	import { HEADINGS } from '#lib/copy/voice.js';
	import RecipeForm from '#lib/features/recipes/RecipeForm.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const heading = pick(HEADINGS.editRecipe);
</script>

<svelte:head>
	<title>Edit {data.recipe.title} · home base</title>
</svelte:head>

<PageHeader title={heading} back={{ href: `/dinner/${data.recipe.id}`, name: 'Recipe' }} />

<RecipeForm
	values={form?.values ?? data.values}
	errors={form?.errors}
	submitLabel="Save"
	photo={data.photoUrl}
/>
