<script lang="ts">
	/**
	 * A shelf on Plan dinner: a short row of recipe tiles you scroll sideways (Your favourites,
	 * Keen to try), above the full A to Z. Each tile is the home's photo of the dish or, without
	 * one, its icon etched into glass, then the name and time; on Keen to try, the faces of
	 * whoever's keen. "See all" filters the A to Z to the same recipes.
	 */
	import IconEtching from '#lib/icons/IconEtching.svelte';
	import { pickIcon } from '#lib/icons/meaning.js';
	import { smallUrl } from '#lib/photo-sizes.js';
	import Avatar from '#lib/ui/Avatar.svelte';
	import type { Profile } from '#lib/types.js';
	import { formatMinutes, type RecipeSummary } from './recipe.js';

	interface Props {
		title: string;
		recipes: RecipeSummary[];
		/** Faces on each tile: recipe id → who (Keen to try). */
		faces?: Record<string, Profile[]>;
		/** "See all": filters the list below to this shelf's recipes. */
		onseeall?: () => void;
	}

	let { title, recipes, faces, onseeall }: Props = $props();
	const id = $props.id();

	// The dish if it's recognisable (a pizza, a pot for a curry), else what's in it: an egg, a
	// carrot for anything vegetarian, a knife and fork for the rest.
	const motif = (recipe: RecipeSummary) =>
		pickIcon(recipe.title, 'dinner')?.icon ??
		(recipe.proteins[0] === 'egg' ? 'egg' : recipe.isVegetarian ? 'carrot' : 'utensils');
</script>

<section class="shelf" aria-labelledby={id}>
	<div class="head">
		<h2 {id}>{title}</h2>
		{#if onseeall}<button type="button" class="see-all" onclick={onseeall}>See all</button>{/if}
	</div>
	<ul class="tiles">
		{#each recipes as recipe (recipe.id)}
			{@const who = faces?.[recipe.id] ?? []}
			<li>
				<a class="tile" href="/dinner/{recipe.id}">
					{#if recipe.photoUrl}
						<img
							class="picture"
							src={smallUrl(recipe.photoUrl)}
							alt=""
							loading="lazy"
							decoding="async"
						/>
					{:else}
						<span class="picture empty" aria-hidden="true"
							><span class="etched"><IconEtching icon={motif(recipe)} /></span></span
						>
					{/if}
					<span class="name">{recipe.title}</span>
					<span class="meta">
						{formatMinutes(recipe.totalMinutes)}
						{#if who.length}
							<span class="faces">
								{#each who as person (person.id)}<Avatar {person} size={18} />{/each}
							</span>
							<span class="visually-hidden">
								, {who.map((person) => person.displayName).join(' and ')} keen
							</span>
						{/if}
					</span>
				</a>
			</li>
		{/each}
	</ul>
</section>

<style>
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-m);
	}

	h2 {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-display-m);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
	}

	.see-all {
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--colour-accent);
		font: inherit;
		font-size: var(--text-small);
	}

	/* A sideways scroll that runs to the screen's edges, so the next tile peeks in. */
	.tiles {
		display: flex;
		gap: 12px;
		margin: 6px calc(-1 * var(--page-gutter, 20px)) 0;
		padding: 0 var(--page-gutter, 20px) 4px;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scroll-padding-inline: var(--page-gutter, 20px);
		scrollbar-width: none;
		list-style: none;
	}

	.tiles::-webkit-scrollbar {
		display: none;
	}

	.tiles li {
		flex: none;
		width: 136px;
		scroll-snap-align: start;
	}

	.tile {
		display: flex;
		flex-direction: column;
		gap: 4px;
		color: inherit;
		text-decoration: none;
		transition: opacity var(--duration-quick) var(--ease-out);
	}

	.tile:global([data-pressed]) {
		opacity: 0.6;
		transition-duration: var(--duration-press);
	}

	.picture {
		width: 136px;
		height: 100px;
		margin-bottom: 4px;
		border-radius: var(--radius-field);
		object-fit: cover;
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.picture.empty {
		display: grid;
		place-items: center;
		background: linear-gradient(160deg, var(--colour-fill-strong), var(--colour-fill));
		--motif-colour: var(--colour-text);
		--motif-opacity: 0.34;
	}

	.etched {
		width: 40px;
	}

	.name {
		display: -webkit-box;
		overflow: hidden;
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		line-height: 1.3;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	.meta {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
	}

	.faces {
		display: flex;
		gap: 3px;
	}
</style>
