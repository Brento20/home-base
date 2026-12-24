<script lang="ts">
	/**
	 * The top of every page: the back link (and Edit across from it), then the title, then a line
	 * or two about the page if it needs one. A page whose first card is its title (a task, a plan,
	 * a post) leaves `title` out and keeps the same top row.
	 */
	import type { Snippet } from 'svelte';
	import type { Back } from './back.js';
	import BackLink from './BackLink.svelte';

	interface Props {
		title?: string;
		back?: Back;
		/** A sentence or two under the title: what the page is for. */
		intro?: string;
		/** Shown at the right of the title, e.g. a new-item button. */
		action?: Snippet;
		/**
		 * Across from the back link, as on iOS, so it's in the same place on every screen and never
		 * squeezes a long title: Edit, or another `.button-edit`.
		 */
		trailing?: Snippet;
		/** There's a photo behind the top row: it gets the solid pills of `.over-picture`. */
		overPicture?: boolean;
	}

	let { title, back, intro, action, trailing, overPicture = false }: Props = $props();
</script>

<header class="page-header" class:untitled={!title}>
	{#if back || trailing}
		<div class="lead" class:over-picture={overPicture}>
			{#if back}<BackLink {...back} />{/if}
			{#if trailing}<span class="trailing">{@render trailing()}</span>{/if}
		</div>
	{/if}
	{#if title}
		<div class="title-row">
			<h1 class="page-title">{title}</h1>
			{#if action}{@render action()}{/if}
		</div>
		{#if intro}<p class="intro">{intro}</p>{/if}
	{/if}
</header>

<style>
	.page-header {
		margin-bottom: var(--space-l);
	}

	.lead {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		/* The back link's own padding is outdented; a pill's edge is already an edge. */
		margin: -10px 0 var(--space-s) -4px;
	}

	.untitled .lead {
		margin-bottom: 0;
	}

	.trailing {
		display: flex;
		gap: 8px;
		margin-left: auto;
	}

	.title-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		min-height: var(--tap-target);
	}

	.intro {
		max-width: 38ch;
		margin: var(--space-xs) 0 0;
		color: var(--colour-text-muted);
		text-wrap: pretty;
	}
</style>
