<script lang="ts">
	/**
	 * A recipe in Plan dinner's A to Z: one line, so the whole library scans quickly. The name,
	 * "Veg" or "Vegan" in green, the total time; the recipe page has the rest. Rows sit under
	 * their letter with hairlines between them, like the rest of the app's lists.
	 */
	import { formatMinutes, type RecipeSummary } from './recipe.js';

	interface Props {
		recipe: RecipeSummary;
	}

	let { recipe }: Props = $props();
</script>

<a class="recipe-row" href="/dinner/{recipe.id}">
	<span class="title">{recipe.title}</span>
	{#if recipe.isVegan}
		<span class="diet">Vegan</span>
	{:else if recipe.isVegetarian}
		<span class="diet"
			><span aria-hidden="true">Veg</span><span class="visually-hidden">Vegetarian</span></span
		>
	{/if}
	<span class="time">{formatMinutes(recipe.totalMinutes)}</span>
</a>

<style>
	.recipe-row {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: var(--tap-target);
		border-bottom: var(--hairline) solid var(--colour-separator);
		color: inherit;
		text-decoration: none;
		transition: opacity var(--duration-quick) var(--ease-out);
	}

	.recipe-row:global([data-pressed]) {
		opacity: 0.6;
		transition-duration: var(--duration-press);
	}

	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-size: var(--text-body);
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.diet {
		flex: none;
		font-size: var(--text-caption);
		color: var(--colour-veg);
	}

	.time {
		flex: none;
		min-width: 5.4em;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	/* With big text the name wraps rather than cutting off. */
	:global([data-text-size='large']) .title {
		white-space: normal;
	}
</style>
