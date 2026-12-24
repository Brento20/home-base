<script lang="ts">
	/**
	 * The top of a game: back, its name in the middle, and one round button. Games have the whole
	 * screen to themselves below this; this row is the app's, in the same place and the same shape
	 * as every other page's (PageHeader.svelte).
	 */
	import type { Snippet } from 'svelte';
	import type { Back } from './back.js';
	import BackLink from './BackLink.svelte';
	import Icon, { type IconName } from './Icon.svelte';

	interface Props {
		name: string;
		icon?: IconName;
		/** Small, after the name: Letterbox's number. */
		note?: string;
		back: Back;
		/** One `.button-edit.icon` at the right. */
		tool?: Snippet;
		/** The game fills the screen, so the bar brings its own margins. */
		edgeToEdge?: boolean;
		/** On a picture, each part sits on its own solid pill. */
		overPicture?: boolean;
		element?: HTMLElement;
	}
	let {
		name,
		icon,
		note,
		back,
		tool,
		edgeToEdge = false,
		overPicture = false,
		element = $bindable()
	}: Props = $props();
</script>

<nav
	class="game-bar"
	class:edge-to-edge={edgeToEdge}
	class:over-picture={overPicture}
	aria-label={name}
	bind:this={element}
>
	<BackLink {...back} />
	<h1 class="game-name">
		{#if icon}<Icon name={icon} size={20} />{/if}{name}{#if note}<span class="note">{note}</span
			>{/if}
	</h1>
	<span class="tool">{@render tool?.()}</span>
</nav>

<style>
	.game-bar {
		display: grid;
		grid-template-columns: minmax(max-content, 1fr) auto minmax(max-content, 1fr);
		align-items: center;
		justify-items: start;
		gap: 8px;
		min-height: var(--tap-target);
		margin: -10px 0 0 -4px;
	}

	/* The page's own padding (the app's layout) less the same nudge. */
	.edge-to-edge {
		margin: 0;
		padding: calc(env(safe-area-inset-top) + 18px) var(--page-gutter) 0
			calc(var(--page-gutter) - 4px);
	}

	.game-name {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
		text-wrap: nowrap;
		-webkit-touch-callout: none;
	}

	.game-name :global(svg) {
		color: var(--colour-accent);
	}

	.note {
		font-family: var(--font-sans);
		font-size: var(--text-small);
		font-weight: var(--weight-regular);
		color: var(--colour-text-muted);
	}

	.tool {
		justify-self: end;
		display: flex;
	}

	.over-picture .game-name {
		box-sizing: border-box;
		padding: 0 16px 0 12px;
	}

	/* A small phone, or Larger Text: the name matters more than its picture. */
	@media (max-width: 374px) {
		.game-name :global(svg) {
			display: none;
		}
	}

	:global(html[data-text-size='large']) .game-name :global(svg) {
		display: none;
	}

	:global(html[data-text-size='large']) .over-picture .game-name {
		padding-inline: 14px;
	}
</style>
